# @anyr/ai-sdk-provider

The [AnyRouter](https://anyrouter.dev/?utm_source=github&utm_medium=readme&utm_campaign=anyrouter-ai-sdk-provider) provider for the [Vercel AI SDK](https://ai-sdk.dev).

Call every model on the AnyRouter gateway through the standard AI SDK
interface — `generateText`, `streamText`, `generateObject`, `embedMany`,
`experimental_decide` —
with one key and one provider.

## Install

```bash
npm install @anyr/ai-sdk-provider ai zod
# or
pnpm add @anyr/ai-sdk-provider ai zod
```

## Quickstart

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { generateText } from "ai"

// Reads ANYROUTER_API_KEY from the environment when omitted.
const anyrouter = createAnyRouter()

const { text } = await generateText({
  model: anyrouter("openai/gpt-4o-mini"),
  prompt: "What is AnyRouter?",
})
console.log(text)
```

## Usage

### generateText

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { generateText } from "ai"

const anyrouter = createAnyRouter({ apiKey: process.env.ANYROUTER_API_KEY })

const { text } = await generateText({
  model: anyrouter("anthropic/claude-opus-4-5"),
  system: "You are a helpful assistant.",
  prompt: "Explain the butterfly effect in one paragraph.",
})
```

### streamText

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { streamText } from "ai"

const anyrouter = createAnyRouter()

const { textStream } = await streamText({
  model: anyrouter("openai/gpt-4o"),
  prompt: "Write a haiku about the ocean.",
})

for await (const chunk of textStream) {
  process.stdout.write(chunk)
}
```

### Reasoning models

Reasoning models (e.g. `deepseek/deepseek-r1`) return their thinking as a
separate stream — the provider surfaces it as the AI SDK's standard reasoning
parts, so `reasoning`/`reasoningText` and the full-stream `reasoning-*` parts
work out of the box.

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { generateText } from "ai"

const anyrouter = createAnyRouter()

const { text, reasoningText } = await generateText({
  model: anyrouter("deepseek/deepseek-r1"),
  prompt: "How many r's are in strawberry?",
})

console.log(reasoningText) // the model's chain of thought
console.log(text) // the final answer
```

### generateObject (structured output)

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { generateObject } from "ai"
import { z } from "zod"

const anyrouter = createAnyRouter()

const { object } = await generateObject({
  model: anyrouter("openai/gpt-4o-mini"),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    tags: z.array(z.string()),
  }),
  prompt: "Summarise the latest AI news in a structured format.",
})

console.log(object.title, object.tags)
```

### Tool calling

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { generateText, tool } from "ai"
import { z } from "zod"

const anyrouter = createAnyRouter()

const { text, toolCalls } = await generateText({
  model: anyrouter("openai/gpt-4o"),
  tools: {
    get_weather: tool({
      description: "Get the current weather in a city.",
      parameters: z.object({ city: z.string() }),
      execute: async ({ city }) => ({ temperature: 22, unit: "C", city }),
    }),
  },
  prompt: "What is the weather in Tokyo?",
})
```

### Embeddings

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { embedMany } from "ai"

const anyrouter = createAnyRouter()

const { embeddings } = await embedMany({
  model: anyrouter.embeddingModel("openai/text-embedding-3-small"),
  values: ["Hello world", "How are you?"],
})

console.log(embeddings[0]) // [0.123, -0.456, ...]
```

### Decisions (`experimental_decide`)

Ask Choice, Score, or Boolean questions against shared state in one call.
The model routes through the gateway decisions endpoint (`POST /decisions`).
Box questions are not supported by the gateway.

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { experimental_decide } from "ai"

const anyrouter = createAnyRouter()

const result = await experimental_decide({
  model: anyrouter.decisionModel("typesafe/jev"),
  state: { message: "I was charged twice." },
  questions: {
    department: {
      type: "choice",
      instructions: "Which team should handle this?",
      criteria: { billing: "Charges and refunds", support: "Other requests" },
    },
    refund: {
      type: "boolean",
      instructions: "Is the customer asking for a refund?",
    },
  },
})

console.log(result.answers.department) // { type: "choice", choice: "billing", probabilities: { billing: 0.9, support: 0.1 } }
console.log(result.answers.refund) // { type: "boolean", probability: 0.92 }
```

State may be text, JSON, or an array of text, JSON, and file parts. File
parts are sent as gateway `images` (`{ mediaType, base64 }`) and only reach
backends that support them. Boolean answers return `probability` (P(true)).
Score answers return a fractional `score` in `[0, levels - 1]`.

### Provider options (routing, session, extra body)

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"
import { generateText } from "ai"

// Set routing preferences at the provider level
const anyrouter = createAnyRouter({
  provider: { only: ["openai"], quantizations: ["bf16"] },
  sessionId: "user-session-abc",
})

// Or override them per-call
const { text } = await generateText({
  model: anyrouter("openai/gpt-4o"),
  prompt: "Hello!",
  experimental_providerMetadata: {
    anyrouter: {
      provider: { order: ["openai", "azure"] },
      sessionId: "per-request-session",
      extraBody: { logprobs: true },
    },
  },
})
```

## Configuration

```ts
import { createAnyRouter } from "@anyr/ai-sdk-provider"

const anyrouter = createAnyRouter({
  // API key — falls back to ANYROUTER_API_KEY env var (resolved lazily at request time)
  apiKey: "<your-anyrouter-key>",

  // API base URL — defaults to https://anyrouter.dev/api/v1
  baseURL: "https://anyrouter.dev/api/v1",

  // Extra headers merged into every request
  headers: { "X-Custom-Header": "value" },

  // Custom fetch implementation (e.g. for logging or proxying)
  fetch: myCustomFetch,

  // Default routing preference forwarded as `provider` in the request body
  provider: { only: ["openai"] },

  // Session ID forwarded as `session_id` — useful for grouping in analytics
  sessionId: "my-session",

  // Extra fields merged into every request body (per-call overrides these)
  extraBody: { safe_mode: true },
})
```

### Extraction (`experimental_extract`)

Pass `anyrouter.extractionModel(...)` — not the chat callable — to `experimental_extract`. Requires `ai` >= 7.0.176.

```ts
import { experimental_extract as extract } from "ai"

const result = await extract({
  model: anyrouter.extractionModel("scaledown/extract-1"),
  state: "Invoice INV-2041 from Acme Corp. Contacts: Ana, Bo.",
  fields: {
    invoiceNumber: { type: "text", instructions: "The invoice number" },
    contacts: { type: "list", items: "text", instructions: "Contact names" },
  },
})

console.log(result.answers.invoiceNumber.value) // 'INV-2041'
console.log(result.answers.contacts.value) // ['Ana', 'Bo']
```

Each key in `fields` has a typed answer in `result.answers`; unfound values are `null`. Field types: `text`, `number`, `date`, `time`, `datetime`, `duration`, `list`. Extraction calls are proxied to `POST {baseURL}/extract`.

## Provider methods

| Method | Returns | Description |
|--------|---------|-------------|
| `anyrouter(modelId)` | `LanguageModelV4` | Shorthand for `anyrouter.chat(modelId)` |
| `anyrouter.chat(modelId)` | `LanguageModelV4` | Chat / instruction language model |
| `anyrouter.languageModel(modelId)` | `LanguageModelV4` | Alias for `.chat()` (ProviderV4 interface) |
| `anyrouter.embeddingModel(modelId)` | `EmbeddingModelV4` | Text embedding model |
| `anyrouter.decisionModel(modelId)` | `DecisionModelV4` | Decision model for `experimental_decide` (Choice, Score, Boolean) |
| `anyrouter.extractionModel(modelId)` | `ExtractionModelV4` | Extraction model for `experimental_extract` (typed field extraction from text, images, and PDFs) |
| `anyrouter.client` | `AnyRouter` | Raw `@anyr/sdk` client (escape hatch) |

## Default export

```ts
import { anyrouter } from "@anyr/ai-sdk-provider"

// Uses ANYROUTER_API_KEY from the environment
const { text } = await generateText({
  model: anyrouter("openai/gpt-4o-mini"),
  prompt: "Hello!",
})
```

Built on [`@anyr/sdk`](https://www.npmjs.com/package/@anyr/sdk).

## License

MIT © Duyet Le
