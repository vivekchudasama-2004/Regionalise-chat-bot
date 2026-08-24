# Deploy target: Hugging Face Space (Docker SDK)

This directory is a **deploy TARGET, not a second app**. The Space wraps the
API's own image (`apps/api/Dockerfile` conventions) — there is exactly one
implementation of the service.

## Space metadata

Put this in the Space repo's `README.md` front-matter:

```yaml
---
title: Health API
emoji: 🩺
colorFrom: teal
colorTo: blue
sdk: docker
app_port: 7860
---
```

## Layout requirements

HF Spaces builds from a single git root. Push this structure to the Space:

```
<space-repo>/
├── README.md            # the front-matter above
├── space.Dockerfile     # rename to Dockerfile when pushing
└── apps/api/…           # copy of apps/api (source + requirements)
```

Build command used by the Space: `space.Dockerfile` (expects `apps/api/` next to it).

## Notes

- Set `LIGHTNING_API_KEY`, `APPWRITE_*`, `SMTP_*` as Space **secrets**.
- The embedded ChromaDB index is ephemeral on Spaces — either bake it into the
  image or persist via a Volume (paid hardware).
