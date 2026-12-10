# AI providers

Pilot and related features call LLM / embedding APIs. Keys are **optional** at install time — skip them and add later.

## Direct keys

| Variable | Use |
|----------|-----|
| `OPENAI_API_KEY` | OpenAI models + embeddings |
| `ANTHROPIC_API_KEY` | Claude models |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Google generative models |
| `DASHSCOPE_API_KEY` / `QWEN_API_KEY` | Qwen via Alibaba DashScope |
| `DASHSCOPE_REGION` | `intl` \| `us` \| `cn` \| `eu` |
| `DASHSCOPE_WORKSPACE_ID` | Required when region is `eu` |
| `QWEN_BASE_URL` | Optional override |

## Vercel AI Gateway

```bash
AI_GATEWAY_ENABLED=1
AI_GATEWAY_API_KEY=...
```

Embeddings may still need `OPENAI_API_KEY` depending on your model routing.

## Tips

- Store keys only in `.env` / orchestrator secrets — never in git
- Restrict provider keys by IP or project when the vendor allows it
- Monitor spend; self-hosted Ostrata does not meter commercial AI credits the same way as ostrata.io
