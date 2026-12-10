import "server-only"
import type Anthropic from "@anthropic-ai/sdk"

/**
 * The shared tool + MCP catalog. Each AI descriptor (agents/*.ts) references
 * tools and MCP servers by name; this file resolves those names to Anthropic
 * definitions. A typo in a descriptor fails loudly here rather than silently
 * dropping a tool.
 */

export const TOOL_REGISTRY: Record<string, Anthropic.Messages.ToolUnion> = {
  // Basic web_search (not the _20260209 variant): its "dynamic filtering" spins
  // up server-side code_execution to pre-filter results, which tripled latency
  // for no quality gain. Two capped variants — budget wants up to 5 rounds,
  // discovery finds 3 plenty.
  web_search: { type: "web_search_20250305", name: "web_search", max_uses: 5 },
  web_search_short: { type: "web_search_20250305", name: "web_search", max_uses: 3 },

  submit_budget: {
    name: "submit_budget",
    description: "Return a price for each indexed line.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        fills: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              index: { type: "integer", description: "0-based index of the unpriced line." },
              amountEuros: {
                type: "number",
                description:
                  "Whole-number price in the trip's currency for the whole line, or -1 if no reliable price.",
              },
              sourceUrl: {
                type: "string",
                description: "Backing web-search URL, or empty string if estimated/none.",
              },
            },
            required: ["index", "amountEuros", "sourceUrl"],
          },
        },
      },
      required: ["fills"],
    },
  },

  propose_ideas: {
    name: "propose_ideas",
    description: "Return new ideas for the couple to choose from.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        ideas: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              kind: {
                type: "string",
                enum: ["big", "small"],
                description:
                  "big = an activity worth comparing options for; small = a place to eat or drink.",
              },
              category: {
                type: "string",
                enum: ["Accommodation", "Transportation", "Activities", "Dining out", "Drinks", "Other"],
                description: "Which kind of event this would be.",
              },
              title: {
                type: "string",
                description: "Short, e.g. 'Kayak trip' or 'Seafood dinner'.",
              },
              place: {
                type: "string",
                description: "The exact place name given for this idea, or empty.",
              },
              day: {
                type: "integer",
                description:
                  "Day number 1..N when the idea clearly belongs on a day; 0 = no preference.",
              },
              why: {
                type: "string",
                description: "One short line: why this suits them.",
              },
            },
            required: ["kind", "category", "title", "place", "day", "why"],
          },
        },
        question: {
          type: "string",
          description:
            "Empty when you proposed ideas. When the input is too thin to ground on, leave ideas empty and put ONE short clarifying question here.",
        },
      },
      required: ["ideas", "question"],
    },
  },

  propose_places: {
    name: "propose_places",
    description: "Return the final shortlist of place suggestions.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        suggestions: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              name: { type: "string" },
              why: {
                type: "string",
                description: "One sentence on why it fits this couple/trip.",
              },
              area: { type: "string", description: "Neighbourhood or area." },
              priceHint: {
                type: "string",
                description:
                  "Rough cost feel as text (e.g. 'mid-range'). Never an exact price.",
              },
              sourceUrl: {
                type: "string",
                description: "A real URL from the web search backing this pick.",
              },
            },
            required: ["name", "why", "area", "priceHint", "sourceUrl"],
          },
        },
      },
      required: ["suggestions"],
    },
  },

  propose_options: {
    name: "propose_options",
    description: "Return real, bookable options for one suggestion, each backed by a search result.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        options: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              name: { type: "string", description: "The business or place name." },
              location: { type: "string", description: "Area or address, short." },
              priceCents: {
                type: ["integer", "null"],
                description:
                  "Published price in hundredths of `currency` (45.00 -> 4500), or null if the search does not show one.",
              },
              currency: { type: "string", description: "ISO 4217 code of the price." },
              priceUnit: { type: "string", enum: ["total", "per_person"] },
              url: {
                type: "string",
                description: "A real URL from a search result for this option. Never invented.",
              },
              reviews: {
                type: "string",
                description: "Rating as shown, e.g. '4.7 (1,200 Google)', or empty if not shown.",
              },
            },
            required: ["name", "location", "priceCents", "currency", "priceUnit", "url", "reviews"],
          },
        },
      },
      required: ["options"],
    },
  },

  propose_suggestion: {
    name: "propose_suggestion",
    description: "Return one short, actionable suggestion for the couple.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        label: {
          type: "string",
          description:
            "A terse header in the app's voice, e.g. '/ suggested' or '/ assistant'.",
        },
        body: {
          type: "string",
          description:
            "One to two sentences: a specific, actionable suggestion grounded in the given context. No preamble.",
        },
      },
      required: ["label", "body"],
    },
  },

  record_trip_learning: {
    name: "record_trip_learning",
    description: "Record what one finished trip teaches about the couple.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        bullets: {
          type: "string",
          description:
            "2 to 4 short markdown bullets on what this trip teaches about the couple as travellers.",
        },
        likes: {
          type: "array",
          description: "Things they clearly liked on this trip. Empty when nothing qualifies.",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              category: {
                type: "string",
                enum: ["food", "activity", "accommodation", "transport"],
              },
              name: {
                type: "string",
                description:
                  "Short and generic, e.g. 'surf' or 'seafood', not a venue name.",
              },
              place: {
                type: "string",
                description:
                  "The location in this trip it was liked at, e.g. 'Famara'; empty string when unclear.",
              },
            },
            required: ["category", "name", "place"],
          },
        },
      },
      required: ["bullets", "likes"],
    },
  },

  propose_trip_ideas: {
    name: "propose_trip_ideas",
    description: "Return new trip ideas picked for this couple.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        ideas: {
          type: "array",
          description: "As many ideas as asked for, each a different destination and direction.",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              pill: {
                type: "string",
                description:
                  "2 to 5 words naming this idea's direction, shown on a button, specific to them, e.g. 'Slow dive week, Red Sea' or 'Surf and seafood north'.",
              },
              label: {
                type: "string",
                description: "The destination, short, e.g. 'Azores, São Miguel'.",
              },
              body: {
                type: "string",
                description:
                  "Two or three sentences: what they would do there and when, and which specific things from their profile it answers. No preamble.",
              },
              plan: {
                type: "object",
                additionalProperties: false,
                description: "The same trip as the answers to the app's new-trip questions. No dates, no prices.",
                properties: {
                  place: {
                    type: "string",
                    description: "The destination as the couple would type it in Where, e.g. 'Malta'.",
                  },
                  what: {
                    type: "string",
                    description: "A few words for what the trip is, e.g. 'diving and trekking'.",
                  },
                  days: {
                    type: "integer",
                    description: "Rough total length in days; 0 when there is no natural length. Equals the stops' nights summed.",
                  },
                  prefs: {
                    type: "object",
                    additionalProperties: false,
                    description:
                      "One short line each, as the couple would answer 'Where will you sleep?', 'How will you get around?', 'What will you do?', 'Groceries or eating out?', 'Anything to avoid?'. Empty string when the idea says nothing.",
                    properties: {
                      stay: { type: "string" },
                      move: { type: "string" },
                      acts: { type: "string" },
                      food: { type: "string" },
                      avoid: { type: "string" },
                    },
                    required: ["stay", "move", "acts", "food", "avoid"],
                  },
                  stops: {
                    type: "array",
                    description:
                      "The trip's bases in order, 1 to 4. One stop unless it really has more than one base.",
                    items: {
                      type: "object",
                      additionalProperties: false,
                      properties: {
                        name: { type: "string", description: "The base, e.g. 'Gozo'." },
                        nights: { type: "integer", description: "At least 1." },
                        travelDay: {
                          type: "boolean",
                          description: "True when arriving here takes most of a day. Always false for the first stop.",
                        },
                        activities: {
                          type: "array",
                          description: "0 to 4 things to do at this base.",
                          items: {
                            type: "object",
                            additionalProperties: false,
                            properties: {
                              title: { type: "string", description: "Short, e.g. 'Wreck dive'." },
                              kind: {
                                type: "string",
                                enum: ["big", "small"],
                                description: "big = an activity worth comparing options for; small = a place to eat or drink.",
                              },
                            },
                            required: ["title", "kind"],
                          },
                        },
                      },
                      required: ["name", "nights", "travelDay", "activities"],
                    },
                  },
                },
                required: ["place", "what", "days", "prefs", "stops"],
              },
            },
            required: ["pill", "label", "body", "plan"],
          },
        },
      },
      required: ["ideas"],
    },
  },

  propose_dispatch: {
    name: "propose_dispatch",
    description:
      "Return up to two things happening where the couple is today. An empty list is a valid answer.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              kind: {
                type: "string",
                enum: ["whats_on", "disrupted", "conditions"],
                description:
                  "whats_on: a festival, market, holiday, concert or match. disrupted: a strike, closure, protest or weather warning. conditions: snow, jellyfish, air quality — something they care about doing. Never surf, swell, diving or tide.",
              },
              title: {
                type: "string",
                description: "The name of the thing. Six words at most.",
              },
              body: {
                type: "string",
                description:
                  "One sentence on what it is and why it matters to them today.",
              },
              window: {
                type: "string",
                description:
                  "The date or span it applies to, e.g. 'Sat 8 Aug' or 'through the weekend'. Never empty — if you cannot date it, do not return it.",
              },
              sourceUrl: {
                type: "string",
                description:
                  "A real URL from the web search backing this item. Never empty, never invented.",
              },
            },
            required: ["kind", "title", "body", "window", "sourceUrl"],
          },
        },
      },
      required: ["items"],
    },
  },

  propose_detail: {
    name: "propose_detail",
    description:
      "Return what the couple wanted to know about one dispatch item, with real links.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        detail: {
          type: "string",
          description:
            "Two to four sentences answering what was asked about this one item. No preamble, no restating the question.",
        },
        links: {
          type: "array",
          description:
            "Up to three real URLs from the search that back the answer. An empty list is allowed.",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              label: {
                type: "string",
                description: "Three words at most, e.g. 'Official programme'.",
              },
              url: {
                type: "string",
                description: "A real URL from a search result. Never invented.",
              },
            },
            required: ["label", "url"],
          },
        },
      },
      required: ["detail", "links"],
    },
  },

  submit_receipt: {
    name: "submit_receipt",
    description: "Return what the receipt shows. Null for anything it doesn't show.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        merchant: { type: ["string", "null"], description: "Shop, restaurant or company name." },
        date: { type: ["string", "null"], description: "Purchase date as yyyy-mm-dd." },
        totalCents: {
          type: ["integer", "null"],
          description: "Total paid, in hundredths of the currency (12.40 -> 1240).",
        },
        currency: { type: ["string", "null"], description: "ISO 4217 code, e.g. EUR." },
        items: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              label: { type: "string" },
              amountCents: { type: ["integer", "null"] },
            },
            required: ["label", "amountCents"],
          },
        },
        summary: {
          type: ["string", "null"],
          description: "One short line, e.g. 'Groceries at Pingo Doce, Funchal'.",
        },
      },
      required: ["merchant", "date", "totalCents", "currency", "items", "summary"],
    },
  },

  submit_document: {
    name: "submit_document",
    description: "Return what the document shows. Null for anything it doesn't show.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        title: {
          type: ["string", "null"],
          description: "Short and specific, e.g. 'Hostel Lisboa' or 'Flights TLV-LIS'.",
        },
        summary: { type: ["string", "null"], description: "One short line of what it covers." },
        reference: { type: ["string", "null"], description: "Booking, confirmation or ticket number." },
        link: { type: ["string", "null"], description: "A web address printed in the document." },
        entries: {
          type: "array",
          description:
            "One entry per separate leg or event (outbound and return flights are two entries); " +
            "one span entry for a continuous stay or rental.",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              label: { type: ["string", "null"], description: "e.g. 'Outbound TLV-LIS', 'Stay', 'Car rental'." },
              startDate: { type: "string", description: "yyyy-mm-dd" },
              endDate: { type: ["string", "null"], description: "yyyy-mm-dd last day of a span, else null." },
              startTime: { type: ["string", "null"], description: "HH:MM 24-hour: departure, check-in, pickup." },
              endTime: { type: ["string", "null"], description: "HH:MM 24-hour: check-out, return." },
              address: { type: ["string", "null"] },
            },
            required: ["label", "startDate", "endDate", "startTime", "endTime", "address"],
          },
        },
      },
      required: ["title", "summary", "reference", "link", "entries"],
    },
  },
}

/** Resolve tool names to Anthropic tool definitions, in order. Throws on an
 * unknown name so a typo in a descriptor fails loudly. */
export function resolveTools(names: string[]): Anthropic.Messages.ToolUnion[] {
  return names.map((n) => {
    const tool = TOOL_REGISTRY[n]
    if (!tool) throw new Error(`Unknown tool: ${n}`)
    return tool
  })
}

/**
 * The MCP catalog: name -> server URL. Empty until a real MCP server is added.
 * To connect an AI to a server, add an entry here, then list its name in the
 * descriptor's `mcpServers`.
 */
const MCP_REGISTRY: Record<string, string> = {}

/** Resolve MCP server names to server-URL definitions. Throws on unknown name. */
export function resolveMcpServers(
  names: string[],
): Anthropic.Beta.Messages.BetaRequestMCPServerURLDefinition[] {
  return names.map((n) => {
    const url = MCP_REGISTRY[n]
    if (!url) throw new Error(`Unknown MCP server: ${n}`)
    return { type: "url", name: n, url }
  })
}

/** Resolve MCP server names to their matching mcp_toolset tool entries. The API
 * requires both the server definition and its toolset entry together. */
export function resolveMcpToolsets(
  names: string[],
): Anthropic.Beta.Messages.BetaMCPToolset[] {
  return names.map((n) => {
    if (!MCP_REGISTRY[n]) throw new Error(`Unknown MCP server: ${n}`)
    return { type: "mcp_toolset", mcp_server_name: n }
  })
}
