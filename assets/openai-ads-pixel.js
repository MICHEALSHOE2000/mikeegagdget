(function (window, document) {
  if (window.oaiq) return;

  const queue = function () {
    queue.q.push(arguments);
  };
  queue.q = [];
  window.oaiq = queue;

  const sdk = document.createElement('script');
  sdk.async = true;
  sdk.src = 'https://bzrcdn.openai.com/sdk/oaiq.min.js';
  document.head.append(sdk);

  const preview = window.location.hostname.endsWith('-michealshoe2000s-projects.vercel.app');
  queue('init', {pixelId: 'JYcuq5BRcbV3epqG6HGcqm', debug: preview});
})(window, document);
