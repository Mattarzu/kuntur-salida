import { check, checkOutputText, fields, matches, object, output, string, validateSchema } from "./schema.js"

function functionName(name) {
  check(typeof name === "string" && /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(name))
  return name
}

function declaration(tool) {
  fields(tool, ["type", "function"])
  check(tool.type === "function")
  fields(tool.function, ["name", "description", "parameters", "strict"])
  const { name, description, parameters, strict } = tool.function
  check(description === undefined || typeof description === "string")
  check(strict === undefined || typeof strict === "boolean")
  return {
    name: functionName(name), description,
    parametersJsonSchema: parameters === undefined ? undefined : validateSchema(parameters)
  }
}

function responseSchema(format) {
  if (format === undefined) return
  fields(format, ["type", "json_schema"])
  if (format.type === "json_schema") {
    fields(format.json_schema, ["name", "strict", "description", "schema"])
    const { name, strict, description, schema } = format.json_schema
    check(string(name, 64) && (strict === undefined || typeof strict === "boolean"))
    check(description === undefined || typeof description === "string")
    return validateSchema(schema)
  }
  check(!("json_schema" in format) && ["json_object", "text"].includes(format.type))
  if (format.type === "json_object") return { type: "object" }
}

function history(messages) {
  check(Array.isArray(messages) && messages.length > 0 && messages.length <= 100)
  const contents = []
  const instructions = []
  const pending = new Map()
  let hasUser = false
  for (const msg of messages) {
    check(object(msg))
    const { role, content, name, tool_calls, tool_call_id } = msg
    if (name !== undefined) check(string(name, 128))
    if (role === "tool") {
      fields(msg, ["role", "content", "name", "tool_call_id"])
      const called = pending.get(tool_call_id)
      check(called && (!name || name === called) && string(content, 131072))
      pending.delete(tool_call_id)
      const part = { functionResponse: { id: tool_call_id, name: called, response: { result: content } } }
      if (contents.at(-1)?.parts[0].functionResponse) contents.at(-1).parts.push(part)
      else contents.push({ role: "user", parts: [part] })
      continue
    }
    check(!pending.size)
    if (role === "assistant" && tool_calls !== undefined) {
      fields(msg, ["role", "content", "name", "tool_calls"])
      check(Array.isArray(tool_calls) && tool_calls.length > 0 && tool_calls.length <= 32)
      check(content == null || typeof content === "string")
      const parts = content ? [{ text: content }] : []
      for (const call of tool_calls) {
        fields(call, ["id", "type", "function", "extra_content"])
        check(call.type === "function" && string(call.id, 128) && !pending.has(call.id))
        fields(call.function, ["name", "arguments"])
        const name = functionName(call.function.name)
        check(string(call.function.arguments))
        const args = JSON.parse(call.function.arguments)
        check(object(args))
        const thoughtSignature = call.extra_content?.google?.thought_signature
        if (call.extra_content !== undefined) {
          fields(call.extra_content, ["google"])
          fields(call.extra_content.google, ["thought_signature"])
          check(string(thoughtSignature, 65536))
        }
        parts.push({ functionCall: { id: call.id, name, args }, thoughtSignature })
        pending.set(call.id, name)
      }
      contents.push({ role: "model", parts })
      continue
    }
    fields(msg, ["role", "content", "name"])
    check(string(content, 131072))
    if (role === "system" || role === "developer") instructions.push({ text: content })
    else {
      check(role === "assistant" || role === "user")
      if (role === "user") hasUser = true
      contents.push({ role: role === "assistant" ? "model" : "user", parts: [{ text: content }] })
    }
  }
  check(hasUser && !pending.size)
  return { contents, instructions }
}

export function chat(body) {
  fields(body, ["messages", "model", "stream", "response_format", "temperature", "max_tokens",
    "max_completion_tokens", "tools", "tool_choice"])
  const { messages, model, temperature, tools, stream = false } = body
  check(model === undefined || string(model, 128))
  check(typeof stream === "boolean")
  check(temperature === undefined || (Number.isFinite(temperature) && temperature >= 0 && temperature <= 2))
  check(!("max_tokens" in body && "max_completion_tokens" in body))
  const maxOutputTokens = "max_tokens" in body ? body.max_tokens :
    "max_completion_tokens" in body ? body.max_completion_tokens : 4096
  check(Number.isInteger(maxOutputTokens) && maxOutputTokens >= 1 && maxOutputTokens <= 8192)
  const schema = responseSchema(body.response_format)
  check(body.tool_choice === undefined || (body.tool_choice === "auto" && tools?.length))
  const functions = []
  if (tools !== undefined) {
    check(Array.isArray(tools) && tools.length <= 32 && !(schema && tools.length))
    functions.push(...tools.map(declaration))
    check(new Set(functions.map(f => f.name)).size === functions.length)
  }
  return { kind: "chat", ...history(messages), schema, stream, functions, config: { temperature, maxOutputTokens } }
}

export function completion(parts, text, input, model) {
  const calls = []
  for (const { functionCall: call, thoughtSignature } of parts) {
    if (!call) continue
    check(calls.length < 32)
    const declaration = input.functions.find(fn => fn.name === call.name)
    const { id = "call_" + crypto.randomUUID(), args = {} } = call
    check(string(id, 128) && !calls.some(item => item.id === id))
    check(declaration && object(args))
    if (declaration.parametersJsonSchema) check(matches(args, declaration.parametersJsonSchema))
    checkOutputText([id, call.name, args, thoughtSignature])
    const item = {
      id, type: "function",
      function: { name: call.name, arguments: JSON.stringify(args) }
    }
    if (thoughtSignature) {
      if (!string(thoughtSignature, 65536)) throw new Error()
      item.extra_content = { google: { thought_signature: thoughtSignature } }
    }
    if (input.stream) item.index = calls.length
    calls.push(item)
  }
  if (!calls.length && !text.trim()) throw new Error()
  if (!input.schema) checkOutputText(text)
  const message = {
    role: "assistant",
    content: input.schema ? JSON.stringify(output(text, input.schema)) : text || null,
    tool_calls: calls.length ? calls : undefined
  }
  const frame = {
    id: "chatcmpl-" + crypto.randomUUID(), created: Math.floor(Date.now() / 1000), model,
    object: input.stream ? "chat.completion.chunk" : "chat.completion",
    choices: [{
      index: 0, [input.stream ? "delta" : "message"]: message,
      finish_reason: calls.length ? "tool_calls" : "stop"
    }]
  }
  const data = JSON.stringify(frame)
  return input.stream ? "data: " + data + "\n\ndata: [DONE]\n\n" : data
}
