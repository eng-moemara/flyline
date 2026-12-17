// Talks to the Python server. Errors carry a message that can be shown as it is.

async function request(path, options) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('The server is not answering. Run "python python/server.py" and try again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'The server sent an answer this page cannot read. Reload and try again.');
  return data;
}

export const getCatalog = () => request('/api/catalog');
export const getComparison = (a, b) => request(`/api/compare?${new URLSearchParams({ a, b })}`);
export const getBuilds = () => request('/api/builds').then((data) => data.builds);
export const removeBuild = (id) => request(`/api/builds/${id}`, { method: 'DELETE' });
export const saveBuild = (build) => request('/api/builds', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(build),
});
