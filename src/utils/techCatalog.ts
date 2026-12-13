import type { ProjectRecord, SpecNode } from '../types';

export interface TechItem {
  id: string;
  name: string;
  category: string;
  docsUrl: string;
  docsLabel: string;
  color: string;
  pattern: RegExp;
}

export const TECH_CATALOG: TechItem[] = [
  {
    id: 'stripe',
    name: 'Stripe',
    category: 'Payments',
    docsUrl: 'https://docs.stripe.com/',
    docsLabel: 'docs.stripe.com',
    color: '#635BFF',
    pattern: /\b(stripe|paymentintent|payment\s*intent|3ds|3d\s*secure)\b/i,
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    category: 'Payments',
    docsUrl: 'https://razorpay.com/docs/',
    docsLabel: 'razorpay.com/docs',
    color: '#3395FF',
    pattern: /\brazorpay\b/i,
  },
  {
    id: 'paypal',
    name: 'PayPal',
    category: 'Payments',
    docsUrl: 'https://developer.paypal.com/docs/',
    docsLabel: 'developer.paypal.com',
    color: '#0070BA',
    pattern: /\bpaypal\b/i,
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL',
    category: 'Database',
    docsUrl: 'https://www.postgresql.org/docs/',
    docsLabel: 'postgresql.org/docs',
    color: '#336791',
    pattern: /\b(postgres|postgresql|pgvector|psql)\b/i,
  },
  {
    id: 'mysql',
    name: 'MySQL',
    category: 'Database',
    docsUrl: 'https://dev.mysql.com/doc/',
    docsLabel: 'dev.mysql.com',
    color: '#4479A1',
    pattern: /\bmysql\b/i,
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    category: 'Database',
    docsUrl: 'https://www.mongodb.com/docs/',
    docsLabel: 'mongodb.com/docs',
    color: '#47A248',
    pattern: /\b(mongodb|mongoose)\b/i,
  },
  {
    id: 'redis',
    name: 'Redis',
    category: 'Cache & Locks',
    docsUrl: 'https://redis.io/docs/',
    docsLabel: 'redis.io/docs',
    color: '#DC382D',
    pattern: /\b(redis|redlock|bullmq)\b/i,
  },
  {
    id: 'sqlite',
    name: 'SQLite',
    category: 'Database',
    docsUrl: 'https://www.sqlite.org/docs.html',
    docsLabel: 'sqlite.org/docs',
    color: '#0F80CC',
    pattern: /\bsqlite\b/i,
  },
  {
    id: 'prisma',
    name: 'Prisma',
    category: 'ORM',
    docsUrl: 'https://www.prisma.io/docs',
    docsLabel: 'prisma.io/docs',
    color: '#2D3748',
    pattern: /\bprisma\b/i,
  },
  {
    id: 'drizzle',
    name: 'Drizzle ORM',
    category: 'ORM',
    docsUrl: 'https://orm.drizzle.team/docs/overview',
    docsLabel: 'orm.drizzle.team',
    color: '#C5F74F',
    pattern: /\bdrizzle\b/i,
  },
  {
    id: 'supabase',
    name: 'Supabase',
    category: 'Backend',
    docsUrl: 'https://supabase.com/docs',
    docsLabel: 'supabase.com/docs',
    color: '#3ECF8E',
    pattern: /\bsupabase\b/i,
  },
  {
    id: 'firebase',
    name: 'Firebase',
    category: 'Backend & Auth',
    docsUrl: 'https://firebase.google.com/docs',
    docsLabel: 'firebase.google.com',
    color: '#FFCA28',
    pattern: /\b(firebase|firestore)\b/i,
  },
  {
    id: 'react',
    name: 'React',
    category: 'Frontend',
    docsUrl: 'https://react.dev/',
    docsLabel: 'react.dev',
    color: '#61DAFB',
    pattern: /\breact(\.js|js)?\b/i,
  },
  {
    id: 'nextjs',
    name: 'Next.js',
    category: 'Framework',
    docsUrl: 'https://nextjs.org/docs',
    docsLabel: 'nextjs.org/docs',
    color: '#E2E8F0',
    pattern: /\bnext\.?js\b/i,
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    category: 'Language',
    docsUrl: 'https://www.typescriptlang.org/docs/',
    docsLabel: 'typescriptlang.org',
    color: '#3178C6',
    pattern: /\btypescript\b/i,
  },
  {
    id: 'tailwind',
    name: 'Tailwind CSS',
    category: 'Styling',
    docsUrl: 'https://tailwindcss.com/docs',
    docsLabel: 'tailwindcss.com',
    color: '#38BDF8',
    pattern: /\btailwind(\s*css)?\b/i,
  },
  {
    id: 'nodejs',
    name: 'Node.js',
    category: 'Runtime',
    docsUrl: 'https://nodejs.org/docs/latest/api/',
    docsLabel: 'nodejs.org/docs',
    color: '#5FA04E',
    pattern: /\bnode\.?js\b/i,
  },
  {
    id: 'express',
    name: 'Express',
    category: 'Backend',
    docsUrl: 'https://expressjs.com/',
    docsLabel: 'expressjs.com',
    color: '#94A3B8',
    pattern: /\bexpress(\.js)?\b/i,
  },
  {
    id: 'graphql',
    name: 'GraphQL',
    category: 'API',
    docsUrl: 'https://graphql.org/learn/',
    docsLabel: 'graphql.org',
    color: '#E10098',
    pattern: /\bgraphql\b/i,
  },
  {
    id: 'openapi',
    name: 'OpenAPI / Swagger',
    category: 'API Spec',
    docsUrl: 'https://swagger.io/specification/',
    docsLabel: 'swagger.io',
    color: '#85EA2D',
    pattern: /\b(openapi|swagger)\b/i,
  },
  {
    id: 'websocket',
    name: 'WebSockets',
    category: 'Realtime',
    docsUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API',
    docsLabel: 'developer.mozilla.org',
    color: '#38BDF8',
    pattern: /\b(websocket|ws:|socket\.io|wss:)\b/i,
  },
  {
    id: 'oauth',
    name: 'OAuth 2.0',
    category: 'Auth',
    docsUrl: 'https://oauth.net/2/',
    docsLabel: 'oauth.net/2',
    color: '#38BDF8',
    pattern: /\b(oauth\s*2?\.?0?|pkce|oidc|openid)\b/i,
  },
  {
    id: 'jwt',
    name: 'JWT',
    category: 'Auth',
    docsUrl: 'https://jwt.io/introduction',
    docsLabel: 'jwt.io',
    color: '#D63AFF',
    pattern: /\b(jwt|json\s*web\s*token|bearer\s*token|refresh\s*token)\b/i,
  },
  {
    id: 'auth0',
    name: 'Auth0',
    category: 'Auth',
    docsUrl: 'https://auth0.com/docs',
    docsLabel: 'auth0.com/docs',
    color: '#EB5424',
    pattern: /\bauth0\b/i,
  },
  {
    id: 'owasp',
    name: 'OWASP',
    category: 'Security',
    docsUrl: 'https://owasp.org/www-project-top-ten/',
    docsLabel: 'owasp.org',
    color: '#F43F5E',
    pattern: /\b(owasp|xss|csrf|sql\s*injection|rate\s*limit)\b/i,
  },
  {
    id: 'pcidss',
    name: 'PCI DSS',
    category: 'Compliance',
    docsUrl: 'https://www.pcisecuritystandards.org/',
    docsLabel: 'pcisecuritystandards.org',
    color: '#F59E0B',
    pattern: /\bpci[\s-]*dss\b/i,
  },
  {
    id: 'kafka',
    name: 'Apache Kafka',
    category: 'Messaging',
    docsUrl: 'https://kafka.apache.org/documentation/',
    docsLabel: 'kafka.apache.org',
    color: '#E2E8F0',
    pattern: /\bkafka\b/i,
  },
  {
    id: 'rabbitmq',
    name: 'RabbitMQ',
    category: 'Messaging',
    docsUrl: 'https://www.rabbitmq.com/docs',
    docsLabel: 'rabbitmq.com/docs',
    color: '#FF6600',
    pattern: /\brabbitmq\b/i,
  },
  {
    id: 'sendgrid',
    name: 'SendGrid',
    category: 'Email',
    docsUrl: 'https://www.twilio.com/docs/sendgrid',
    docsLabel: 'twilio.com/sendgrid',
    color: '#1A82E2',
    pattern: /\bsendgrid\b/i,
  },
  {
    id: 'twilio',
    name: 'Twilio',
    category: 'SMS / Comms',
    docsUrl: 'https://www.twilio.com/docs',
    docsLabel: 'twilio.com/docs',
    color: '#F22F46',
    pattern: /\btwilio\b/i,
  },
  {
    id: 'aws_s3',
    name: 'AWS S3',
    category: 'Storage',
    docsUrl: 'https://docs.aws.amazon.com/s3/',
    docsLabel: 'docs.aws.amazon.com',
    color: '#FF9900',
    pattern: /\b(aws\s*s3|s3\s*bucket|amazon\s*s3)\b/i,
  },
  {
    id: 'docker',
    name: 'Docker',
    category: 'Containers',
    docsUrl: 'https://docs.docker.com/',
    docsLabel: 'docs.docker.com',
    color: '#2496ED',
    pattern: /\bdocker\b/i,
  },
  {
    id: 'kubernetes',
    name: 'Kubernetes',
    category: 'Orchestration',
    docsUrl: 'https://kubernetes.io/docs/',
    docsLabel: 'kubernetes.io/docs',
    color: '#326CE5',
    pattern: /\b(kubernetes|k8s)\b/i,
  },
  {
    id: 'playwright',
    name: 'Playwright',
    category: 'Testing',
    docsUrl: 'https://playwright.dev/docs/intro',
    docsLabel: 'playwright.dev',
    color: '#2EAD33',
    pattern: /\bplaywright\b/i,
  },
  {
    id: 'vitest',
    name: 'Vitest / Jest',
    category: 'Testing',
    docsUrl: 'https://vitest.dev/guide/',
    docsLabel: 'vitest.dev',
    color: '#6E9F18',
    pattern: /\b(vitest|jest)\b/i,
  },
  {
    id: 'k6',
    name: 'Grafana k6',
    category: 'Load Testing',
    docsUrl: 'https://grafana.com/docs/k6/latest/',
    docsLabel: 'grafana.com/k6',
    color: '#7D64FF',
    pattern: /\b(k6|load\s*test(ing)?)\b/i,
  },
  {
    id: 'webhook',
    name: 'Webhooks (HMAC)',
    category: 'Integration',
    docsUrl: 'https://webhooks.fyi/',
    docsLabel: 'webhooks.fyi',
    color: '#38BDF8',
    pattern: /\bwebhooks?\b/i,
  },
  {
    id: 'rest',
    name: 'REST / HTTP',
    category: 'API',
    docsUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP',
    docsLabel: 'developer.mozilla.org',
    color: '#60A5FA',
    pattern: /\b(rest\s*api|restful|http\s*(200|201|400|401|403|404|409|429|500)|post\s+\/|get\s+\/|put\s+\/|delete\s+\/)\b/i,
  },
];

export function detectNodeTechnologies(node: SpecNode): TechItem[] {
  const parts = [
    node.title,
    node.description,
    node.detailedContent,
    node.source?.originalStatement ?? '',
    ...(node.externalReferences ?? []).map((r) => `${r.title} ${r.url}`),
    ...(node.pendingEnrichment?.suggestedDependencies ?? []),
  ];
  const haystack = parts.join(' ');
  const matched: TechItem[] = [];
  const seen = new Set<string>();

  for (const tech of TECH_CATALOG) {
    if (seen.has(tech.id)) continue;
    if (tech.pattern.test(haystack)) {
      seen.add(tech.id);
      matched.push(tech);
    }
  }

  return matched;
}

export function detectProjectTechnologies(
  project: ProjectRecord,
): Array<{ tech: TechItem; nodeIds: string[] }> {
  const map = new Map<string, { tech: TechItem; nodeIds: string[] }>();
  for (const node of project.nodes) {
    for (const tech of detectNodeTechnologies(node)) {
      const existing = map.get(tech.id);
      if (existing) {
        existing.nodeIds.push(node.id);
      } else {
        map.set(tech.id, { tech, nodeIds: [node.id] });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.nodeIds.length - a.nodeIds.length);
}
