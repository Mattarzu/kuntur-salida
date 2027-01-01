import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
import { test } from 'node:test';

function object(value, field) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), field);
}

function text(value, field) {
  assert.ok(typeof value === 'string' && value.trim(), field);
}

function uniqueNames(entries, field) {
  assert.ok(Array.isArray(entries) && entries.length > 0, field);
  const names = new Set();
  for (const entry of entries) {
    text(entry.name, field + '.name');
    assert.ok(!names.has(entry.name), 'Duplicate name in ' + field);
    names.add(entry.name);
  }
  return names;
}

function manifest(data) {
  const names = uniqueNames(data.networks, 'networks');
  text(data.llm_router?.base_url, 'llm_router.base_url');
  text(data.peer_policy?.mode, 'peer_policy.mode');
  for (const entry of data.networks) {
    text(entry.front_man, 'front_man');
    text(entry.hocon, 'hocon');
  }
  return names;
}

function localNetworkPath(path, hocon) {
  // The synthetic base resolves paths only. No deployment origin is mapped to this checkout.
  const base = new URL('https://site.invalid/' + path.split(sep).map(encodeURIComponent).join('/'));
  const target = new URL(hocon, base);
  assert.ok(['http:', 'https:'].includes(target.protocol), 'Expected a web network location');
  if (target.origin !== base.origin || URL.canParse(hocon) || hocon.startsWith('//')) return null;
  // Compare against readdirSync names without turning encoded separators into directories.
  const parts = target.pathname.slice(1).split('/').map(decodeURIComponent);
  assert.ok(parts.every(part => !/[/\\]/.test(part)), 'Encoded separator in network path');
  assert.ok(parts.at(-1).endsWith('.network.json'), 'Expected a resolved network file');
  return parts.join(sep);
}

function webUrl(target) {
  text(target, 'External URL');
  assert.ok(URL.canParse(target), 'Invalid external URL');
  const url = new URL(target);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  assert.ok(url.protocol === 'https:' || (loopback && url.protocol === 'http:'), 'Expected HTTPS');
  assert.ok(!url.username && !url.password, 'Unexpected URL credentials');
  return url;
}

function peerUrl(target) {
  assert.ok(webUrl(target).pathname.split('/').at(-1), 'Expected a named peer');
}

function network(data, front, bindings = {}) {
  text(data.metadata?.description, 'metadata.description');
  const names = uniqueNames(data.tools, 'tools');
  if (data.link_slots !== undefined) object(data.link_slots, 'link_slots');
  const agents = data.tools.filter(tool => !Object.hasOwn(tool, 'toolbox'));
  assert.ok(agents.length, 'Missing agents');
  if (front) assert.ok(agents.some(agent => agent.name === front), 'Unknown front_man');
  for (const agent of data.tools) {
    if (Object.hasOwn(agent, 'toolbox')) {
      text(agent.toolbox, 'toolbox');
      continue;
    }
    text(agent.function?.description, 'function.description');
    text(agent.instructions, 'instructions');
    if (agent.function.parameters !== undefined) object(agent.function.parameters, 'parameters');
    if (agent.tools === undefined) continue;
    assert.ok(Array.isArray(agent.tools), 'Agent tools must be an array');
    for (const call of agent.tools) {
      if (typeof call !== 'string') {
        webUrl(call?.url);
      } else if (URL.canParse(call)) {
        peerUrl(call);
      } else {
        text(call, 'Agent or tool reference');
        assert.ok(names.has(call) || Object.hasOwn(data.link_slots ?? {}, call) ||
          Object.hasOwn(bindings, call), 'Unknown agent, tool or peer link');
      }
    }
  }
}

function links(data, localNames) {
  assert.equal(data.version, 1);
  object(data.networks, 'links.networks');
  for (const [name, bindings] of Object.entries(data.networks)) {
    text(name, 'Local network name');
    if (localNames) assert.ok(localNames.has(name), 'Unknown local network in links.json');
    object(bindings, 'Peer bindings');
    for (const [alias, target] of Object.entries(bindings)) {
      text(alias, 'Peer name');
      peerUrl(target);
    }
  }
}

test('Open Agentic Web checks reject duplicate networks, missing front agents and invalid peers', () => {
  const entry = { name: 'ridge', front_man: 'guide', hocon: './ridge.network.json' };
  const site = {
    networks: [entry], llm_router: { base_url: '/api/v1' }, peer_policy: { mode: 'closed' },
  };
  const graph = {
    metadata: { description: 'Trail planner' },
    tools: [
      { name: 'guide', function: { description: 'Plan' }, instructions: 'Check wind', tools: ['wind'] },
      { name: 'wind', function: { description: 'Wind' }, instructions: 'Report gusts', tools: [] },
    ],
  };
  const peers = { version: 1, networks: { ridge: { forecast: 'https://peer.example/wind' } } };
  const names = manifest(site);
  network(graph, entry.front_man);
  assert.throws(() => network({ ...graph, tools: [graph.tools[0]] }, 'guide'), /Unknown agent/);
  links(peers, names);
  assert.throws(() => manifest({ ...site, networks: [entry, entry] }));
  assert.throws(() => network(graph, 'absent'));
  assert.throws(() => network({ ...graph, tools: [] }));
  assert.throws(() => links(peers, new Set(['unknown'])));
  peers.networks.ridge.forecast = 'http://peer.example/wind';
  assert.throws(() => links(peers, names));
});

test('Agent calls can use declared tools, peer links, direct URLs and MCP descriptors', () => {
  const guide = {
    name: 'guide', function: { description: 'Plan' }, instructions: 'Check wind',
    tools: ['profile', 'weather', 'forecast', 'https://peer.example/wind',
      { url: 'https://tools.example/mcp', tools: ['search'] }],
  };
  const graph = {
    metadata: { description: 'Trail planner' },
    link_slots: { weather: { description: 'Weather station' } },
    tools: [guide, { name: 'profile', toolbox: 'website_profile' }],
  };
  const bindings = { forecast: 'https://peer.example/wind' };
  network(graph, 'guide', bindings);
  assert.throws(() => network(graph, 'guide'), /Unknown agent/);
  for (const call of ['toString', 'website_missing', { url: 'wind' }, 'http://peer.example/wind']) {
    assert.throws(() => network({ ...graph, tools: [{ ...guide, tools: [call] }] }, 'guide'));
  }
});

test('Only local hocon references resolve to files beside the manifest or under the site root', () => {
  const path = join('nested', 'agent-manifest.json');
  assert.equal(localNetworkPath(path, './ridge.network.json'), join('nested', 'ridge.network.json'));
  assert.equal(localNetworkPath(path, '/ridge.network.json'), 'ridge.network.json');
  assert.equal(localNetworkPath(path, 'https://elsewhere.invalid/ridge.network.json'), null);
  assert.equal(localNetworkPath(path, '//elsewhere.invalid/ridge.network.json'), null);
});

test('A hocon query or fragment neither changes nor supplies the local filename', () => {
  const path = 'agent-manifest.json';
  const file = 'kuntur_salida.network.json';
  const site = {
    networks: [
      { name: 'ridge', front_man: 'guide', hocon: './' + file + '?v=3' },
      { name: 'peer', front_man: 'wind', hocon: 'https://peer.example/' + file + '?v=3#top' },
    ],
    llm_router: { base_url: '/api/v1' }, peer_policy: { mode: 'closed' },
  };
  manifest(site);
  assert.deepEqual(site.networks.map(entry => localNetworkPath(path, entry.hocon)), [file, null]);
  assert.equal(localNetworkPath(path, './' + file + '#top'), file);
  assert.equal(localNetworkPath(path, './ridge%2Enetwork.json?v=3#top'), 'ridge.network.json');
  for (const suffix of ['?file=' + file, '#' + file]) {
    assert.throws(() => localNetworkPath(path, './wrong.txt' + suffix), /network file/);
  }
});

test('Unicode hocon paths match local filenames only for local references', () => {
  const path = join('Área', 'agent-manifest.json');
  const file = join('Área', 'Cañada.network.json');
  assert.equal(localNetworkPath(path, './Cañada.network.json'), file);
  assert.equal(localNetworkPath(path, './Ca%C3%B1ada.network.json'), file);
  assert.equal(localNetworkPath(path, '/Área/Cañada.network.json'), file);
  assert.throws(() => localNetworkPath(path, './dir%2FCañada.network.json'), /separator/);
  assert.equal(localNetworkPath(path, 'https://site.invalid/Área/Cañada.network.json'), null);
  assert.equal(localNetworkPath(path, '//site.invalid/Área/Ca%C3%B1ada.network.json'), null);
});

function readJson(path) {
  const source = readFileSync(path, 'utf8');
  try {
    return JSON.parse(source);
  } catch {
    assert.fail('Invalid JSON in ' + path);
  }
}

for (const site of ['apps/salida', 'apps/weather-peer']) {
  const paths = existsSync(site) ? readdirSync(site, { recursive: true }) : [];
  const networks = paths.filter(path => path.endsWith('.network.json'));
  const manifests = paths.filter(path => basename(path) === 'agent-manifest.json');
  const maps = paths.filter(path => basename(path) === 'links.json');

  function* references() {
    for (const path of manifests) {
      const data = readJson(join(site, path));
      manifest(data);
      for (const entry of data.networks) {
        yield { path, entry, file: localNetworkPath(path, entry.hocon) };
      }
    }
  }

  test(site + ' manifest and network references', async (t) => {
    if (!manifests.length) return t.skip('No agent-manifest.json in ' + site + ' yet');
    for (const { path, entry, file } of references()) {
      if (file === null) {
        await t.test(path + ' / ' + entry.name, {
          skip: 'Remote hocon verification pending offline',
        });
      } else {
        assert.ok(networks.includes(file), 'Missing network referenced by ' + path);
      }
    }
  });

  test(site + ' published networks', (t) => {
    if (!networks.length) return t.skip('No *.network.json in ' + site + ' yet');
    const entries = [...references()];
    for (const file of networks) {
      const graph = readJson(join(site, file));
      const matches = entries.filter(ref => ref.file === file);
      if (!matches.length) {
        const name = graph.metadata?.name ?? basename(file, '.network.json');
        network(graph, undefined, bindingsFor(file, name));
      }
      for (const { path, entry } of matches) {
        network(graph, entry.front_man, bindingsFor(path, entry.name));
      }
    }
  });

  function bindingsFor(path, name) {
    const map = join(site, dirname(path), 'links.json');
    if (existsSync(map)) return readJson(map).networks[name];
  }

  test(site + ' peer bindings', (t) => {
    if (!maps.length) return t.skip('No links.json in ' + site + ' yet');
    for (const path of maps) {
      const sibling = join(site, dirname(path), 'agent-manifest.json');
      const names = existsSync(sibling) ? manifest(readJson(sibling)) : undefined;
      links(readJson(join(site, path)), names);
    }
  });
}
