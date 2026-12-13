import { computeAutoLayout, runDeterministicValidation } from '../utils/graphEngine.ts';
import type { ProjectRecord, SpecEdge, SpecNode } from '../types.ts';

const now = '2026-12-10T09:00:00.000Z';
const v2Time = '2026-12-11T14:30:00.000Z';

function seedNode(
  partial: Omit<
    SpecNode,
    'createdAt' | 'updatedAt' | 'version' | 'versions' | 'position' | 'qualityScore' | 'qualityStatus' | 'externalReferences'
  > & {
    externalReferences?: SpecNode['externalReferences'];
    updatedAt?: string;
    version?: number;
    versions?: SpecNode['versions'];
  },
): SpecNode {
  const version = partial.version ?? 1;
  const updatedAt = partial.updatedAt ?? now;
  const defaultVersions: SpecNode['versions'] = partial.versions ?? [
    {
      version: 1,
      title: partial.title,
      description: partial.description,
      detailedContent: partial.detailedContent,
      status: partial.status,
      priority: partial.priority,
      timestamp: now,
      changeDescription: 'Initial extraction from sample client brief.',
      changeSource: 'initial_extraction',
      approvalStatus: 'approved',
    },
  ];
  return {
    ...partial,
    position: { x: 0, y: 0 },
    createdAt: now,
    updatedAt,
    version,
    versions: defaultVersions,
    qualityScore: 90,
    qualityStatus: 'excellent',
    externalReferences: partial.externalReferences ?? [],
  };
}

export const GUEST_CHECKOUT_DEMO_SCENARIO = {
  triggerNodeId: 'BR-001',
  proposedTitle: 'Guest & Registered Checkout Allowed',
  proposedDescription: 'Customers can complete purchases either as guests using an email address or via a registered account.',
  proposedDetailedContent:
    'Customers must be able to place orders without creating an account first. Guest shoppers provide an email address, shipping address, and payment method. The system issues a signed order-lookup token for tracking, while optionally offering one-click account creation after order confirmation.',
  summary: 'Allow customers to purchase as guests instead of requiring account registration before checkout.',
};

export function createDemoProject(): ProjectRecord {
  const rawNodes: SpecNode[] = [
    seedNode({
      id: 'CS-001',
      type: 'client_statement',
      title: 'Online Storefront Launch Brief',
      description: 'Launch a fast, reliable e-commerce checkout where customers browse products, manage a cart, pay securely, and track orders.',
      detailedContent:
        'Sample Client Statement: "We need an online store for our direct-to-consumer catalog. Customers must register before purchasing so we can keep clean order history and handle returns. Payments go through Stripe, and order confirmation emails should fire immediately."',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '1',
        section: 'Executive Goals',
        originalStatement: 'Customers must register before purchasing so we can keep clean order history and handle returns.',
      },
      priority: 'critical',
      status: 'confirmed',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'BR-001',
      type: 'business_rule',
      title: 'Mandatory Account Registration Before Purchase',
      description: 'Customers must register and verify an account before entering the checkout payment step.',
      detailedContent:
        'All purchase transactions require an authenticated customer_id referencing the users table. Unauthenticated shoppers can browse products and add items to a cart, but clicking Proceed to Checkout redirects them to Sign In / Create Account.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '1',
        section: 'Checkout Policy',
        originalStatement: 'Customers must register before purchasing.',
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
      version: 2,
      updatedAt: v2Time,
      versions: [
        {
          version: 1,
          title: 'Account Required for Checkout',
          description: 'Users must log in before purchasing.',
          detailedContent: 'Checkout requires an active login session.',
          status: 'draft',
          priority: 'high',
          timestamp: now,
          changeDescription: 'Initial extraction from sample brief.',
          changeSource: 'initial_extraction',
          approvalStatus: 'approved',
        },
        {
          version: 2,
          title: 'Mandatory Account Registration Before Purchase',
          description: 'Customers must register and verify an account before entering the checkout payment step.',
          detailedContent:
            'All purchase transactions require an authenticated customer_id referencing the users table. Unauthenticated shoppers can browse products and add items to a cart, but clicking Proceed to Checkout redirects them to Sign In / Create Account.',
          status: 'approved',
          priority: 'critical',
          timestamp: v2Time,
          changeDescription: 'Baseline approval after stakeholder review of return-policy traceability.',
          changeSource: 'user_edit',
          approvalStatus: 'approved',
          previousSnapshot: {
            title: 'Account Required for Checkout',
            description: 'Users must log in before purchasing.',
            detailedContent: 'Checkout requires an active login session.',
          },
        },
      ],
    }),
    seedNode({
      id: 'FR-001',
      type: 'functional_req',
      title: 'Customer Authentication & Session Management',
      description: 'Support email/password registration, login, password reset, and HTTP-only session tokens.',
      detailedContent:
        'Provide registration with email verification, secure login using Argon2id password hashing, JWT/opaque HTTP-only session cookies with 7-day rolling expiry, and role-based access control separating shoppers from admins.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '2',
        section: 'Identity & Access',
        originalStatement: 'Customers must register before purchasing.',
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'needs_verification',
    }),
    seedNode({
      id: 'FR-002',
      type: 'functional_req',
      title: 'Product Catalogue & Search',
      description: 'Display filterable product listings with SKU variants, stock status, pricing, and image galleries.',
      detailedContent:
        'Shoppers can browse categories, search by keyword, filter by price range/availability, and inspect detailed SKU pages. Inventory quantities sync atomically with order placement to avoid overselling.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '2',
        section: 'Storefront',
        originalStatement: 'Customers browse products with live inventory and pricing.',
      },
      priority: 'high',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'FR-003',
      type: 'functional_req',
      title: 'Shopping Cart Management',
      description: 'Allow shoppers to add, update quantity, remove items, and persist cart contents across sessions.',
      detailedContent:
        'Cart supports quantity adjustments, promo code preview, subtotal/tax estimation, and server-side persistence. Cart items validate against active SKU inventory before entering checkout.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '2',
        section: 'Cart & Checkout',
        originalStatement: 'Customers manage a cart across browsing sessions.',
      },
      priority: 'high',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'FR-004',
      type: 'functional_req',
      title: 'Authenticated Checkout Workflow',
      description: 'Guide registered customers through shipping address, delivery tier, payment confirmation, and order receipt.',
      detailedContent:
        'Multi-step checkout verifies the authenticated customer session, validates shipping address format, locks inventory for 10 minutes, creates a PaymentIntent, and redirects to the order confirmation view upon capture.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'Cart & Checkout',
        originalStatement: 'Customers must register before purchasing and complete payment.',
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'FR-005',
      type: 'functional_req',
      title: 'Order Management & Fulfillment Tracking',
      description: 'Create immutable order records, manage fulfillment status transitions, and support return requests.',
      detailedContent:
        'Orders transition through pending_payment -> paid -> packed -> shipped -> delivered (or refunded/cancelled). Customers inspect history inside their account portal and initiate return requests within 30 days.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'Post-Purchase',
        originalStatement: 'Track order history and handle returns.',
      },
      priority: 'high',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'NFR-001',
      type: 'non_functional_req',
      title: 'Checkout Latency & PCI Compliance',
      description: 'Checkout APIs must respond in p95 < 400ms and offload card data collection to PCI-DSS Level 1 hosted fields.',
      detailedContent:
        'Target 99.9% monthly uptime for storefront and checkout routes. Card numbers never touch application servers; use Stripe Elements/PaymentIntent tokenization. Rate-limit auth and checkout endpoints.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '4',
        section: 'Security & Performance',
        originalStatement: 'Payments must be secure and checkout responsive.',
        isInferred: true,
      },
      priority: 'critical',
      status: 'confirmed',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'US-001',
      type: 'user_story',
      title: 'Registered Shopper Completes Purchase',
      description: 'As a registered customer, I want to check out with my saved address and receive an order receipt.',
      detailedContent:
        'So that I can track shipping status and request returns later without re-entering contact details on every order.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'User Journeys',
        originalStatement: 'Customers must register before purchasing.',
      },
      priority: 'high',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'CMP-001',
      type: 'component',
      title: 'Checkout Orchestrator Service',
      description: 'Coordinates session verification, cart validation, inventory reservation, tax calculation, and payment initiation.',
      detailedContent:
        'Backend domain service enforcing BR-001 before creating orders. Emits order.created and payment.succeeded events to fulfillment and notification workers using idempotency keys.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'System Design',
        originalStatement: 'Derived from checkout workflow requirements.',
        isInferred: true,
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'API-001',
      type: 'api',
      title: 'Stripe Payment Gateway Integration',
      description: 'POST /api/payments/intents and webhook handler verifying payment_intent.succeeded signatures.',
      detailedContent:
        'Integrates Stripe PaymentIntents API with automatic 3DS handling, idempotency keys derived from cart_id + attempt, and webhook signature verification using raw request body.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'Payments',
        originalStatement: 'Payments go through Stripe.',
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'enriched',
      externalReferences: [
        {
          id: 'ref-stripe-pi',
          title: 'Stripe Payment Intents API Reference',
          url: 'https://docs.stripe.com/api/payment_intents',
          source: 'docs.stripe.com',
          snippet: 'Use PaymentIntents to manage the payment lifecycle including 3D Secure authentication, idempotency, and asynchronous webhooks.',
          retrievedAt: v2Time,
          category: 'official_docs',
        },
      ],
    }),
    seedNode({
      id: 'API-002',
      type: 'api',
      title: 'POST /api/checkout/sessions',
      description: 'Authenticated endpoint creating a checkout session from the active cart and returning Stripe client_secret.',
      detailedContent:
        'Requires valid Bearer/cookie auth session (401 Unauthorized otherwise). Request payload: { cartId, shippingAddressId, shippingTier }. Response: { orderId, clientSecret, expiresAt }.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'API Contract',
        originalStatement: 'Derived from checkout flow.',
        isInferred: true,
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'DB-001',
      type: 'db_entity',
      title: 'users Table',
      description: 'Stores registered customer accounts, hashed passwords, verification state, and saved addresses.',
      detailedContent:
        'Columns: id (UUID PK), email (TEXT UNIQUE NOT NULL), password_hash (TEXT NOT NULL), email_verified_at (TIMESTAMPTZ), role (TEXT), created_at (TIMESTAMPTZ).',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '2',
        section: 'Data Model',
        originalStatement: 'Derived from customer registration requirement.',
        isInferred: true,
      },
      priority: 'high',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'DB-002',
      type: 'db_entity',
      title: 'orders Table',
      description: 'Persists order headers, non-null customer_id FK, totals, shipping snapshot, and payment status.',
      detailedContent:
        'Columns: id (UUID PK), order_number (TEXT UNIQUE), customer_id (UUID NOT NULL REFERENCES users(id)), status (TEXT), currency (CHAR(3)), total_cents (INTEGER), stripe_payment_intent_id (TEXT), created_at (TIMESTAMPTZ).',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'Data Model',
        originalStatement: 'Keep clean order history and handle returns.',
        isInferred: true,
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'AC-001',
      type: 'acceptance_criteria',
      title: 'Checkout Requires Authenticated Session',
      description: 'Unauthenticated checkout requests return HTTP 401 and redirect UI visitors to Sign In.',
      detailedContent:
        'Given an unauthenticated visitor with items in cart, when they click Proceed to Checkout or call POST /api/checkout/sessions, then the API returns 401 and the UI navigates to /auth/login preserving the cart.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'Acceptance Criteria',
        originalStatement: 'Customers must register before purchasing.',
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'TC-001',
      type: 'test_case',
      title: 'Block Unauthenticated Checkout Submission',
      description: 'E2E & API test verifying guests cannot submit POST /api/checkout/sessions without auth.',
      detailedContent:
        'Steps: 1) Add SKU-101 to cart without logging in. 2) Navigate to /checkout. 3) Assert redirect to /auth/login. 4) Send direct POST /api/checkout/sessions without Authorization header. 5) Assert HTTP 401 and zero rows inserted into orders.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '3',
        section: 'Verification Plan',
        originalStatement: 'Customers must register before purchasing.',
      },
      priority: 'critical',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
    seedNode({
      id: 'TC-002',
      type: 'test_case',
      title: 'End-to-End Stripe Payment Capture',
      description: 'Verify successful PaymentIntent webhook updates order status from pending_payment to paid.',
      detailedContent:
        'Steps: 1) Sign in as verified test user. 2) Create checkout session. 3) Trigger signed payment_intent.succeeded webhook with matching orderId. 4) Assert orders.status === "paid" and confirmation email job queued.',
      source: {
        documentName: 'client_brief_ecommerce_sample.pdf',
        page: '4',
        section: 'Verification Plan',
        originalStatement: 'Payments go through Stripe, and order confirmation emails fire immediately.',
      },
      priority: 'high',
      status: 'approved',
      enrichmentStatus: 'not_enriched',
    }),
  ];

  const edges: SpecEdge[] = [
    { id: 'e-cs1-br1', source: 'CS-001', target: 'BR-001', label: 'derives' },
    { id: 'e-cs1-fr2', source: 'CS-001', target: 'FR-002', label: 'derives' },
    { id: 'e-cs1-fr3', source: 'CS-001', target: 'FR-003', label: 'derives' },
    { id: 'e-cs1-nfr1', source: 'CS-001', target: 'NFR-001', label: 'derives' },
    { id: 'e-br1-fr1', source: 'BR-001', target: 'FR-001', label: 'constrained_by' },
    { id: 'e-br1-fr4', source: 'BR-001', target: 'FR-004', label: 'constrained_by' },
    { id: 'e-br1-ac1', source: 'BR-001', target: 'AC-001', label: 'derives' },
    { id: 'e-br1-us1', source: 'BR-001', target: 'US-001', label: 'constrained_by' },
    { id: 'e-fr1-db1', source: 'FR-001', target: 'DB-001', label: 'reads_writes' },
    { id: 'e-fr2-fr3', source: 'FR-002', target: 'FR-003', label: 'relates_to' },
    { id: 'e-fr3-fr4', source: 'FR-003', target: 'FR-004', label: 'triggers' },
    { id: 'e-fr4-cmp1', source: 'FR-004', target: 'CMP-001', label: 'implements' },
    { id: 'e-fr4-fr5', source: 'FR-004', target: 'FR-005', label: 'triggers' },
    { id: 'e-cmp1-api1', source: 'CMP-001', target: 'API-001', label: 'depends_on' },
    { id: 'e-cmp1-api2', source: 'CMP-001', target: 'API-002', label: 'exposes' },
    { id: 'e-api2-db2', source: 'API-002', target: 'DB-002', label: 'reads_writes' },
    { id: 'e-db2-db1', source: 'DB-002', target: 'DB-001', label: 'depends_on' },
    { id: 'e-nfr1-api1', source: 'NFR-001', target: 'API-001', label: 'constrained_by' },
    { id: 'e-ac1-tc1', source: 'AC-001', target: 'TC-001', label: 'verifies' },
    { id: 'e-api1-tc2', source: 'API-001', target: 'TC-002', label: 'verifies' },
    { id: 'e-fr5-db2', source: 'FR-005', target: 'DB-002', label: 'reads_writes', isInferred: true },
  ];

  const laidOut = computeAutoLayout(rawNodes, edges, 'LR');
  const { issues, nodeScores } = runDeterministicValidation(laidOut, edges);

  const scoredNodes = laidOut.map((n) => ({
    ...n,
    qualityScore: nodeScores[n.id]?.qualityScore ?? n.qualityScore,
    qualityStatus: nodeScores[n.id]?.qualityStatus ?? n.qualityStatus,
  }));

  const v1SnapshotNodes = scoredNodes.map((n) =>
    n.id === 'BR-001'
      ? {
          ...n,
          version: 1,
          status: 'draft' as const,
          title: 'Account Required for Checkout',
          description: 'Users must log in before purchasing.',
        }
      : n,
  );

  return {
    id: 'proj-novacommerce-demo',
    name: 'NovaCommerce Checkout (Sample)',
    description:
      'Sample demonstration project illustrating a complete e-commerce specification graph. Try the ready-to-run "Guest Checkout" What-If simulation to inspect dependency propagation from BR-001 across APIs, database entities, acceptance criteria, and test cases.',
    isSample: true,
    createdAt: now,
    updatedAt: v2Time,
    currentVersion: 2,
    approvedBaselineVersion: 2,
    sourceDocuments: [
      {
        id: 'doc-sample-1',
        name: 'client_brief_ecommerce_sample.pdf',
        type: 'text',
        uploadedAt: now,
        contentPreview: 'Sample D2C e-commerce launch brief covering registration, catalog, cart, Stripe checkout, and order tracking.',
        rawText:
          'We need an online store for our direct-to-consumer catalog. Customers must register before purchasing so we can keep clean order history and handle returns. Payments go through Stripe, and order confirmation emails should fire immediately.',
      },
    ],
    nodes: scoredNodes,
    edges,
    clarifications: [
      {
        id: 'clar-001',
        targetNodeId: 'BR-001',
        category: 'missing_business_rule',
        priority: 'critical',
        question: 'Should first-time shoppers be allowed to complete checkout as guests to reduce cart abandonment?',
        context: 'Currently BR-001 enforces mandatory account registration, which conflicts with typical D2C conversion goals.',
        suggestedOptions: [
          'Keep mandatory registration for all orders',
          'Allow guest checkout with email and optional post-purchase signup',
          'Allow guest checkout only under a specific order value threshold',
        ],
        status: 'open',
      },
      {
        id: 'clar-002',
        targetNodeId: 'FR-005',
        category: 'incomplete_workflow',
        priority: 'high',
        question: 'What is the refund approval workflow for partial returns after an order has shipped?',
        context: 'FR-005 notes a 30-day return window but does not specify restocking fees, manual approval, or Stripe refund timing.',
        suggestedOptions: [
          'Auto-approve within 30 days on carrier scan',
          'Require admin review before triggering Stripe refund',
        ],
        status: 'open',
      },
      {
        id: 'clar-003',
        targetNodeId: 'NFR-001',
        category: 'security_performance',
        priority: 'medium',
        question: 'Which regional privacy regulations apply to stored customer email and shipping addresses?',
        context: 'Data retention and deletion endpoints differ for GDPR, CCPA, and regional tax invoicing laws.',
        suggestedOptions: ['GDPR (EU)', 'CCPA (California)', 'Both GDPR and CCPA'],
        status: 'open',
      },
    ],
    validationIssues: issues,
    activeSimulation: null,
    projectVersions: [
      {
        id: 'pv-1',
        versionNumber: 1,
        label: 'Initial AI Extraction',
        description: 'Extracted 17 connected specification nodes from sample client brief.',
        timestamp: now,
        source: 'initial',
        isBaseline: false,
        changedNodeIds: scoredNodes.map((n) => n.id),
        nodes: v1SnapshotNodes,
        edges,
      },
      {
        id: 'pv-2',
        versionNumber: 2,
        label: 'Approved Baseline v2',
        description: 'Refined BR-001 registration policy and attached Stripe PaymentIntents reference to API-001.',
        timestamp: v2Time,
        source: 'baseline',
        isBaseline: true,
        changedNodeIds: ['BR-001', 'API-001'],
        nodes: scoredNodes,
        edges,
      },
    ],
    chatMessages: [
      {
        id: 'msg-welcome',
        role: 'assistant',
        mode: 'read',
        content:
          'Ask me anything about this project, or switch to Write mode to propose updates.',
        timestamp: v2Time,
        referencedNodeIds: ['BR-001', 'FR-004', 'API-001'],
      },
    ],
    auditLog: [
      {
        id: 'log-1',
        timestamp: now,
        action: 'PROJECT_CREATED',
        actor: 'Sample Seed',
        details: 'Initialized NovaCommerce Checkout (Sample) with 17 nodes and 21 relationships.',
      },
      {
        id: 'log-2',
        timestamp: v2Time,
        action: 'BASELINE_APPROVED',
        actor: 'Spec Lead',
        details: 'Marked v2 as the approved project baseline.',
        nodeIds: ['BR-001', 'API-001'],
      },
    ],
    serperUsage: {
      searchesUsed: 1,
      budgetLimit: 2500,
      cacheHits: 0,
      cache: {},
    },
  };
}
