import {
  type Experimental_ExtractionModelV4 as ExtractionModelV4,
  type Experimental_ExtractionModelV4Answer as ExtractionModelV4Answer,
  type Experimental_ExtractionModelV4CallOptions as ExtractionModelV4CallOptions,
  type Experimental_ExtractionModelV4Result as ExtractionModelV4Result,
  type SharedV4Headers,
} from "@ai-sdk/provider"
import {
  combineHeaders,
  createJsonErrorResponseHandler,
  createJsonResponseHandler,
  postJsonToApi,
} from "@ai-sdk/provider-utils"
import { z } from "zod"

const anyRouterErrorSchema = z.object({
  error: z
    .object({
      code: z.string().optional(),
      message: z.string().optional(),
    })
    .optional(),
})

const extractionResponseSchema = z.object({
  model: z.string().optional(),
  answers: z.record(z.string(), z.unknown()),
  usage: z
    .object({
      input_tokens: z.number().optional(),
      output_tokens: z.number().optional(),
      total_tokens: z.number().optional(),
    })
    .optional(),
  warnings: z.array(z.unknown()).optional(),
})

export interface AnyRouterExtractionConfig {
  provider: string
  baseURL: string
  headers: () => Record<string, string | undefined>
  fetch?: typeof globalThis.fetch
}

const SUPPORTED_FIELD_TYPES = [
  "text",
  "number",
  "date",
  "time",
  "datetime",
  "duration",
  "list",
] as const

/**
 * Extraction model for `experimental_extract` against the AnyRouter gateway.
 *
 * POSTs the shared `state` plus a typed `fields` map to
 * `POST {baseURL}/extract` and returns one typed answer per field. Usage:
 *
 * ```ts
 * import { experimental_extract } from "ai"
 * const result = await experimental_extract({
 *   model: anyrouter.extractionModel("scaledown/extract-1"),
 *   state: "Invoice INV-2041 from Acme Corp. Contacts: Ana, Bo.",
 *   fields: {
 *     invoiceNumber: { type: "text", instructions: "The invoice number" },
 *     contacts: { type: "list", items: "text", instructions: "Contact names" },
 *   },
 * })
 * ```
 */
export class AnyRouterExtractionModel implements ExtractionModelV4 {
  readonly specificationVersion = "v4" as const
  readonly provider: string
  readonly modelId: string
  readonly supportedFieldTypes = SUPPORTED_FIELD_TYPES

  private readonly config: AnyRouterExtractionConfig

  constructor(modelId: string, config: AnyRouterExtractionConfig) {
    this.modelId = modelId
    this.provider = config.provider
    this.config = config
  }

  async doExtract(options: ExtractionModelV4CallOptions): Promise<ExtractionModelV4Result> {
    const body: Record<string, unknown> = {
      model: this.modelId,
      state: options.state,
      fields: options.fields,
      ...(options.referenceDate ? { referenceDate: options.referenceDate } : {}),
      ...(options.maxOutputTokens ? { maxOutputTokens: options.maxOutputTokens } : {}),
    }

    const { value: response, responseHeaders } = await postJsonToApi({
      url: `${this.config.baseURL}/extract`,
      headers: combineHeaders(this.config.headers(), options.headers),
      body,
      failedResponseHandler: createJsonErrorResponseHandler({
        errorSchema: anyRouterErrorSchema,
        errorToMessage: (data) => data.error?.message ?? "AnyRouter extract API error",
        isRetryable: (response) => response.status >= 500,
      }),
      successfulResponseHandler: createJsonResponseHandler(extractionResponseSchema),
      abortSignal: options.abortSignal,
      fetch: this.config.fetch,
    })

    const answers: Record<string, ExtractionModelV4Answer> = {}
    for (const [id, raw] of Object.entries(response.answers)) {
      answers[id] = normalizeAnswer(raw)
    }

    return {
      answers,
      usage: response.usage
        ? {
            inputTokens: response.usage.input_tokens,
            outputTokens: response.usage.output_tokens,
          }
        : undefined,
      warnings: [],
      response: response.model
        ? { modelId: response.model, headers: responseHeaders as SharedV4Headers }
        : undefined,
    }
  }
}

function normalizeAnswer(raw: unknown): ExtractionModelV4Answer {
  if (!raw || typeof raw !== "object") {
    return { type: "refusal" }
  }
  const answer = raw as Record<string, unknown>
  const type = typeof answer.type === "string" ? answer.type : undefined
  if (type === "refusal") {
    return { type: "refusal" }
  }
  if (!SUPPORTED_FIELD_TYPES.includes(type as (typeof SUPPORTED_FIELD_TYPES)[number])) {
    return { type: "refusal" }
  }
  return answer as unknown as ExtractionModelV4Answer
}
