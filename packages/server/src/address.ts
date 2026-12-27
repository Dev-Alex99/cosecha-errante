import type { IncomingMessage } from 'node:http';
import { BlockList, isIP } from 'node:net';
import type { Log } from './log.ts';

/** Who sends a request, for the limits. */
export type AddressOf = (req: IncomingMessage) => string;

/** Loopback and the networks nobody can reach from the internet: where the proxy of a host, or of the same machine, is. */
const PRIVATE =
  '127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10, 169.254.0.0/16, ::1, fc00::/7, fe80::/10';

/** The only header where each proxy adds what it sees after what it was given, instead of replacing it. */
const CHAIN = 'x-forwarded-for';

/** The bare address in `203.0.113.7:4711`, `[2001:db8::1]:4711` or `::ffff:203.0.113.7`, or null if there is none. */
function bare(text: string): string | null {
  const ip = text
    .trim()
    .replace(/^\[(.*)\](?::\d+)?$/, '$1')
    .replace(/^::ffff:(?=\d+\.)/i, '')
    .replace(/^([\d.]+):\d+$/, '$1');
  return isIP(ip) ? ip : null;
}

const family = (ip: string): 'ipv4' | 'ipv6' => (isIP(ip) === 4 ? 'ipv4' : 'ipv6');

/** Throws if an entry is wrong: a proxy that is not believed would make one player of all of them. */
function parseNetworks(list: string): BlockList {
  const networks = new BlockList();
  for (const entry of list.split(',').map((text) => text.trim())) {
    const [ip, bits, ...rest] = entry.split('/');
    const longest = isIP(ip) === 4 ? 32 : 128;
    const prefix = bits === undefined ? longest : /^\d+$/.test(bits) ? Number(bits) : 0;
    // Zero bits is every address there is, and then any visitor could write the header.
    if (!isIP(ip) || rest.length > 0 || prefix < 1 || prefix > longest)
      throw new Error(`"${entry}" in PROXY_ADDRESSES is not an address or a network such as 10.0.0.0/8`);
    networks.addSubnet(ip, prefix, family(ip));
  }
  return networks;
}

/**
 * Where the address of a visitor comes from. Without `header`, from the connection, which nobody can forge. With it, from
 * what the proxy writes there, and only if the connection comes from the proxy: from the private networks, or from
 * `proxies` if given. Whatever does not prove an address counts as whoever holds the connection, never as what it says.
 */
export function addressReader(header: string, proxies: string, log: Log): AddressOf {
  const name = header.trim().toLowerCase();
  if (!/^[\w-]*$/.test(name)) throw new Error(`"${header}" in ADDRESS_HEADER is not the name of a header`);
  const believed = parseNetworks(proxies.trim() || PRIVATE);

  const warned = new Set<string>();
  // Each one once, because it is about how the server is set up. Without the address, which may be that of a player.
  const warn = (message: string): void => {
    if (!warned.has(message)) log({ event: 'warning', message });
    warned.add(message);
  };

  return ({ socket, headersDistinct }) => {
    const peer = bare(socket.remoteAddress ?? '') ?? '';
    const fromProxy = believed.check(peer, family(peer));
    if (!name) {
      if (fromProxy && headersDistinct[CHAIN])
        warn('there seems to be a proxy: without ADDRESS_HEADER, all the players behind it share the limits of one');
      return peer;
    }
    if (!fromProxy) {
      warn(
        `a connection did not come from the proxy: ${name} was not read. If it was the proxy, name it in PROXY_ADDRESSES`,
      );
      return peer;
    }
    const written = (headersDistinct[name] ?? []).flatMap((line) => line.split(','));
    // In a chain, only the last one was written by the proxy. In any other header, two mean that one is the visitor's.
    const address = name === CHAIN || written.length === 1 ? bare(written.at(-1) ?? '') : null;
    if (!address) warn(`the proxy sent no single address in ${name}: those players share the limits of one`);
    return address ?? peer;
  };
}
