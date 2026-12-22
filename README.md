# FOCAS CRM: browser app

React + Vite. The API is in the separate server repo.

- Local: `npm install && npm run dev` (http://localhost:5173, needs the API on :5070)
- Production: Vercel, at https://crm.focasedu.com. Set the environment variable
  `VITE_API_URL=https://crm-api.focasedu.com`, then redeploy whenever it changes.
