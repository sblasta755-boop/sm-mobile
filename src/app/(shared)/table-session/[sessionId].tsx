// The table screen for roles that have no Tables tab (supervisors and managers). It is the waiter's own screen, so a
// manager closing a table from a home card sees exactly what the waiter sees. It lives here because the (app) group
// is the field app, which sends every management role back to its own home.
export { default } from "../../(app)/tables/[sessionId]";
