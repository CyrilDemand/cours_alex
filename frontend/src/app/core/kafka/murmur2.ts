/**
 * Copie fidèle de `org.apache.kafka.common.utils.Utils.murmur2` / `toPositive` (client Java Kafka).
 * Le DefaultPartitioner choisit la partition d'un message avec clé ainsi :
 *   toPositive(murmur2(utf8(clé))) % nombreDePartitions
 * Les entiers sont des int Java (32 bits signés) : Math.imul et `| 0` reproduisent le débordement.
 */
export function murmur2(data: Uint8Array): number {
  const length = data.length;
  const seed = 0x9747b28c | 0;
  const m = 0x5bd1e995;
  const r = 24;
  let h = seed ^ length;
  const length4 = length >> 2;
  for (let i = 0; i < length4; i++) {
    const i4 = i * 4;
    let k = data[i4] + (data[i4 + 1] << 8) + (data[i4 + 2] << 16) + (data[i4 + 3] << 24);
    k = Math.imul(k, m);
    k ^= k >>> r;
    k = Math.imul(k, m);
    h = Math.imul(h, m);
    h ^= k;
  }
  const rest = length & ~3;
  // Équivalent du switch Java sans break (case 3 → 2 → 1).
  const reste = length % 4;
  if (reste >= 3) h ^= data[rest + 2] << 16;
  if (reste >= 2) h ^= data[rest + 1] << 8;
  if (reste >= 1) {
    h ^= data[rest];
    h = Math.imul(h, m);
  }
  h ^= h >>> 13;
  h = Math.imul(h, m);
  h ^= h >>> 15;
  return h | 0;
}

export function toPositive(n: number): number {
  return n & 0x7fffffff;
}

/** Partition d'une clé, comme le DefaultPartitioner du client Java. */
export function partitionPourCle(cle: string, nbPartitions: number): number {
  return toPositive(murmur2(new TextEncoder().encode(cle))) % nbPartitions;
}
