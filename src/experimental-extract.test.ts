import { experimental_extract as extract } from "ai"
import { describe, expect, it } from "vitest"
import { createAnyRouter } from "./anyrouter-provider"

describe("experimental_extract with AnyRouter", () => {
  it("works with anyrouter.extractionModel(...)", async () => {
    const ar = createAnyRouter({
      apiKey: "test-test",
      fetch: async () =>
        new Response(
          JSON.stringify({
            model: "scaledown/extract-1",
            answers: {
              invoiceNumber: { type: "text", value: "INV-2041" },
              contacts: { type: "list", value: ["Ana", "Bo"] },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    })

    const result = await extract({
      model: ar.extractionModel("scaledown/extract-1"),
      state: "Invoice INV-2041 from Acme Corp. Contacts: Ana, Bo.",
      fields: {
        invoiceNumber: { type: "text", instructions: "The invoice number" },
        contacts: { type: "list", items: "text", instructions: "Contact names" },
      },
    })

    expect(result.answers.invoiceNumber.value).toBe("INV-2041")
    expect(result.answers.contacts.value).toEqual(["Ana", "Bo"])
  })
})
