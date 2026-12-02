export default {
  async fetch(request, env) {
    return new Response("PAYVAND - پیوند با موفقیت راه‌اندازی شد!", {
      headers: {
        "content-type": "text/plain; charset=UTF-8"
      }
    });
  }
};
