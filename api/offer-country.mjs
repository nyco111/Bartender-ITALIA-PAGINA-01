export default {
  fetch(request) {
    const country = request.headers.get('x-vercel-ip-country');
    return Response.json(
      { country: /^[A-Z]{2}$/.test(country ?? '') ? country : null },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  },
};
