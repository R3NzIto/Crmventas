import { getRedisConnection } from "@/lib/redis";

export interface RateLimitRule {
  /** Prefijo del contador en Redis, uno por endpoint. */
  key: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Ventana fija sobre Redis: INCR del contador y EXPIRE en el primer golpe.
 * Es aproximado en el borde de la ventana, pero alcanza para frenar automatizadores
 * contra endpoints publicos sin sumar dependencias.
 */
export async function checkRateLimit(rule: RateLimitRule, identifier: string): Promise<RateLimitResult> {
  const redisKey = `ratelimit:${rule.key}:${identifier}`;

  try {
    const redis = getRedisConnection();
    const hits = await redis.incr(redisKey);
    if (hits === 1) {
      await redis.expire(redisKey, rule.windowSeconds);
    }

    if (hits > rule.limit) {
      const ttl = await redis.ttl(redisKey);
      return { allowed: false, remaining: 0, retryAfterSeconds: ttl > 0 ? ttl : rule.windowSeconds };
    }

    return { allowed: true, remaining: rule.limit - hits, retryAfterSeconds: 0 };
  } catch (error) {
    // Redis caido no puede tumbar el formulario publico: se deja pasar y se registra.
    console.error(`Rate limit no disponible para ${rule.key}`, error);
    return { allowed: true, remaining: rule.limit, retryAfterSeconds: 0 };
  }
}

/**
 * IP del cliente segun los headers del proxy. Solo se usa como clave de rate limit,
 * nunca para autorizar: es un valor que el cliente puede falsificar.
 */
export function clientIdentifier(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}
