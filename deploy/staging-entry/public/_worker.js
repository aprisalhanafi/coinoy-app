const stagingHost='coinoy-staging-afi.pages.dev';

export default {
  fetch(request,env) {
    // Cloudflare also assigns deployment URLs. Only the stable staging host can reach the application.
    const url=new URL(request.url);
    if(url.protocol!=='https:'||url.hostname!==stagingHost) {
      return new Response('Coinoy staging opens at '+stagingHost+'.',{
        status:404,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'},
      });
    }
    return env.PRIVATE_STAGE.fetch(request);
  },
};
