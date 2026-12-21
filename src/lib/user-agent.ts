/**
 * The User-Agent every outbound request identifies itself with.
 *
 * Wikimedia's User-Agent policy (meta.wikimedia.org/wiki/User-Agent_policy)
 * asks an automated client to name itself and give a way to contact whoever
 * runs it, in the shape `client/version (contact) library/version`, and says a
 * generic or contactless one may be blocked without notice. The other sources
 * here ask the same in looser words. So there is one string, it names the
 * project and its site, and every adapter sends it.
 *
 * An earlier set of strings pointed at the bare `https://github.com/`, which
 * names nobody, and one claimed to be node-fetch, which this project does not
 * use (Node's built-in fetch is undici).
 */
export const USER_AGENT = `ActualPlayDB/0.1 (https://actualplaydb.com; actual-play credit index) Node.js/${process.versions.node}`;
