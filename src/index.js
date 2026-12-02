export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        success: true,
        app: "PAYVAND",
        message: "سرور پیوند فعال است"
      });
    }

    return env.ASSETS.fetch(request);
  }
};
