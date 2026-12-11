# RentLedger frontend

React UI for RentLedger. Run npm ci and npm run build from this repository. The static output is dist/.

For Vercel, copy vercel.json.example to vercel.json and replace YOUR-RENDER-SERVICE.onrender.com with the deployed Spring Boot hostname. Use the project root and the Other framework preset. The rewrite keeps /api on the frontend origin for secure session cookies. Set RENTLEDGER_PUBLIC_ORIGIN on the backend to the exact frontend HTTPS URL.

Database credentials and beta secrets are configured only on the backend.
