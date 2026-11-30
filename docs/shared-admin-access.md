# Password-only administration

The TanStack application now verifies the shared administrator password on the server and stores access in an encrypted HTTP-only cookie. ADMIN_PASSWORD and ADMIN_SESSION_SECRET must be configured as server-only environment variables. Their values are intentionally absent from this repository. Changing ADMIN_PASSWORD invalidates existing sessions.

The public calendar remains public. Each administrative write verifies the encrypted session before loading the privileged database client. Apply the service-role-only save_service_shared SQL function and regenerate database types before deploying this code to another backend.

This implementation requires TanStack Start server hosting. GitHub Pages is static hosting and cannot execute these server functions. The existing GitHub Pages publication is intentionally not redeployed by this commit; publish the Lovable app for the new administration flow. Do not replace server verification with a client-side password comparison.
