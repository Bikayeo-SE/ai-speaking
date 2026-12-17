# AI Speaking

A text-to-speech web app. Users sign in with Google, type text, choose a voice and speed, and get an MP3 they can play, download and find again in their history. Access is sold as 1-day, 7-day and 1-month plans, after 5 free requests.

## Stack

| Part | Path | Technology |
|---|---|---|
| Web app | `frontend` | Angular 21 (standalone components, signals) |
| API | `backend` | ASP.NET Core (.NET 8) |
| Speech | | Azure AI Speech, neural voices through SSML |
| Data | | Supabase (Postgres through its REST API) |
| Payments | | Lemon Squeezy checkout and signed webhooks |
| Infrastructure | `infra`, `azure-pipelines.yml` | Bicep, Azure App Service, Static Web Apps, Azure DevOps |

## Features

- Neural voices in 15 languages, with five speeds and up to 5,000 characters per request.
- Interface in 14 languages, including right-to-left Arabic text. Labels without a translation fall back to English.
- Google sign-in. The API checks the ID token and its audience on every request.
- Private history per user: replay, reuse the text, delete one item or clear all.
- Free trial, plans and checkout. The plan is activated by a webhook whose HMAC signature is verified. Each payment counts once, however many events arrive, and buying again extends the current plan.
- Admin page with users, requests, characters and estimated speech cost.

## How a request works

1. The browser sends the text, voice and speed with the Google ID token.
2. The API resolves the user, then checks for an active plan or a remaining free request. Otherwise it answers `402`.
3. It builds the SSML and calls Azure AI Speech.
4. It stores the profile, history item and usage with the estimated cost, then returns the MP3.

## Run locally

You need the .NET 8 SDK, Node 22, an Azure AI Speech resource, a Supabase project and a Google OAuth client ID. Lemon Squeezy is only needed for payments.

Set these as environment variables. Do not put real values in `appsettings.json`.

| Variable | Required |
|---|---|
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | Yes |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Yes |
| `GOOGLE_AUTH_CLIENT_ID` | Yes, for sign-in |
| `ADMIN_EMAILS` (comma separated) | For the admin page |
| `LEMON_SQUEEZY_API_KEY`, `LEMON_SQUEEZY_STORE_ID`, `LEMON_SQUEEZY_WEBHOOK_SECRET`, `LEMON_SQUEEZY_RETURN_URL` | For payments |
| `LEMON_SQUEEZY_VARIANT_DAY_1`, `LEMON_SQUEEZY_VARIANT_DAY_7`, `LEMON_SQUEEZY_VARIANT_MONTH_1` | For payments |

```bash
cd backend && dotnet run --launch-profile http   # http://localhost:5212, Swagger at /swagger
cd frontend && npm ci && npm start               # http://localhost:4200
```

The Supabase project needs the tables `user_profiles`, `tts_history`, `tts_usage`, `user_subscriptions` (unique on `user_id`) and `payment_transactions` (primary key `id`). Their columns are the record types at the end of `backend/Infrastructure/Persistence/SupabaseDataStore.cs`.

## Tests

```bash
dotnet test tests/TtsApi.Tests
```

They run the real service code against in-memory stand-ins for Supabase, Google and Azure Speech, and cover webhooks, request validation and admin access.

## Deployment

1. Set `supabaseServiceRoleKey`, `supabaseAnonKey` and `supabaseJwtSecret` as secret variables in Azure DevOps, and your project reference in `infra/azure-pipelines-infra.yml`.
2. Run `infra/azure-pipelines-infra.yml` to create the Azure resources.
3. Add the Google, admin and Lemon Squeezy variables above to the App Service settings.
4. Set `cloudApiBase` in `frontend/src/app/app.ts` to your API address, then run `azure-pipelines.yml`.

Both pipelines run by hand only.

## Known limits

- The web app has no automated tests yet.
- Audio is stored in Postgres as Base64, which suits short clips only.
