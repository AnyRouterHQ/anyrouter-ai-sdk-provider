import { describe, expect, it } from "vitest"
import { createAnyRouter } from "./anyrouter-provider"

describe("AnyRouterExtractionModel.doExtract()", () => {
  it("posts state + fields to /extract and maps answers", async () => {
    let capturedUrl = ""
    let capturedBody: unknown
    const ar = createAnyRouter({
      apiKey: "test-test",
      fetch: async (url, init) => {
        capturedUrl = String(url)
        capturedBody = JSON.parse(init?.body as string)
        return new Response(
          JSON.stringify({
            model: "scaledown/extract-1",
            answers: {
              invoiceNumber: { type: "text", value: "INV-2041", confidence: 0.99 },
              contacts: { type: "list", value: ["Ana", "Bo"], items: [{ confidence: 0.9 }, { confidence: 0.8 }] },
            },
            usage: { input_tokens: 42, output_tokens: 9 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        )
      },
    })

    const result = await ar
      .extractionModel("scaledown/extract-1")
      .doExtract({
        state: [{ type: "text", text: "Invoice INV-2041 from Acme Corp. Contacts: Ana, Bo." }],
        fields: {
          invoiceNumber: { type: "text", instructions: "The invoice number" },
          contacts: { type: "list", items: "text", instructions: "Contact names" },
        },
      })

    expect(capturedUrl.endsWith("/extract")).toBe(true)
    const body = capturedBody as Record<string, unknown>
    expect(body.model).toBe("scaledown/extract-1")
    expect(body.fields).toEqual({
      invoiceNumber: { type: "text", instructions: "The invoice number" },
      contacts: { type: "list", items: "text", instructions: "Contact names" },
    })
    expect(result.answers.invoiceNumber).toEqual({ type: "text", value: "INV-2041", confidence: 0.99 })
    expect(result.answers.contacts).toEqual({
      type: "list",
      value: ["Ana", "Bo"],
      items: [{ confidence: 0.9 }, { confidence: 0.8 }],
    })
    expect(result.usage).toEqual({ inputTokens: 42, outputTokens: 9 })
  })

  it("exposes supported field types and maps unknown shapes to refusal", async () => {
    const ar = createAnyRouter({
      apiKey: "test-test",
      fetch: async () =>
        new Response(JSON.stringify({ answers: { weird: { type: "nope" } } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    })
    const model = ar.extractionModel("scaledown/extract-1")
    expect(model.supportedFieldTypes).toContain("text")
    expect(model.supportedFieldTypes).toContain("list")
    const result = await model.doExtract({
      state: [{ type: "text", text: "x" }],
      fields: { weird: { type: "text" } },
    })
    expect(result.answers.weird).toEqual({ type: "refusal" })
  })
})
