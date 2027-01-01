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
    assert.ok(entry.hocon.endsWith('.network.json'), 'Expected a resolved network file');
  }
  return names;
}

function network(data, front) {
  text(data.metadata?.description, 'metadata.description');
  uniqueNames(data.tools, 'tools');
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
      text(typeof call === 'string' ? call : call?.url, 'Agent or tool reference');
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
      text(target, 'Peer URL');
      assert.ok(URL.canParse(target), 'Invalid peer URL');
      const url = new URL(target);
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      assert.ok(url.protocol === 'https:' || (loopback && url.protocol === 'http:'), 'Expected HTTPS');
      assert.ok(!url.username && !url.password && url.pathname.split('/').at(-1), 'Expected a named peer');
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
  links(peers, names);
  assert.throws(() => manifest({ ...site, networks: [entry, entry] }));
  assert.throws(() => network(graph, 'absent'));
  assert.throws(() => network({ ...graph, tools: [] }));
  assert.throws(() => links(peers, new Set(['unknown'])));
  peers.networks.ridge.forecast = 'http://peer.example/wind';
  assert.throws(() => links(peers, names));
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

  test(site + ' manifest and network references', (t) => {
    if (!manifests.length) return t.skip('No agent-manifest.json in ' + site + ' yet');
    for (const path of manifests) {
      const data = readJson(join(site, path));
      manifest(data);
      if (!networks.length) continue;
      for (const entry of data.networks) {
        const target = new URL(entry.hocon, 'https://site.example/' + path.split(sep).join('/'));
        const file = target.pathname.slice(1).split('/').join(sep);
        assert.ok(networks.includes(file), 'Missing network referenced by ' + path);
        network(readJson(join(site, file)), entry.front_man);
      }
    }
  });

  test(site + ' published networks', (t) => {
    if (!networks.length) return t.skip('No *.network.json in ' + site + ' yet');
    for (const path of networks) network(readJson(join(site, path)));
  });

  test(site + ' peer bindings', (t) => {
    if (!maps.length) return t.skip('No links.json in ' + site + ' yet');
    for (const path of maps) {
      const sibling = join(site, dirname(path), 'agent-manifest.json');
      const names = existsSync(sibling) ? manifest(readJson(sibling)) : undefined;
      links(readJson(join(site, path)), names);
    }
  });
}
