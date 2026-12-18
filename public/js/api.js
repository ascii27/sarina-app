// Talks to the server. All rules (right or wrong, stars, balance) live there.

async function getJSON(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
}

// Her profile: star balance, owned treats, outfit, unicorn name.
export const getMe = () => getJSON("/api/me");

// A content file from data/, such as "eva".
export const getContent = name => getJSON(`/api/content/${name}`);
