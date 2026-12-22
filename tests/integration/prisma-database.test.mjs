import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.ts";
import {
  assertProjectOwner,
  ProjectNotFoundError,
} from "../../features/projects/services/assert-project-owner.ts";
import { findPublishedProjectBySlug } from "../../features/projects/repositories/prisma-published-projects.ts";
import { createPrismaClerkWebhookStore } from "../../features/users/repositories/prisma-clerk-webhook-store.ts";
import { processClerkWebhook } from "../../features/users/services/process-clerk-webhook.ts";
import { processPaymentWebhookWithClient } from "../../features/payments/services/process-payment-webhook.ts";
import { generateQrCodeWithClient, QrAllowanceExceededError } from "../../features/qr-codes/services/qr-code-service.ts";
import { getDashboardOverview, getUsageSummary } from "../../features/dashboard/services/dashboard-service.ts";
import {
  claimGuestProjectWithClient,
  transitionProjectPublicationWithClient,
} from "../../features/projects/repositories/prisma-projects.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
describe(
  "Prisma database integration",
  {
    skip: databaseUrl
      ? false
      : "Set TEST_DATABASE_URL to an isolated, migrated, seeded test database.",
  },
  () => {
    if (!databaseUrl) return;

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
    after(async () => prisma.$disconnect());

    it("persists project relations and denies another user's ownership", async () => {
      const unique = randomUUID();
      const owner = await prisma.user.create({
        data: { clerkId: `integration_owner_${unique}`, email: null },
      });
      const otherUser = await prisma.user.create({
        data: { clerkId: `integration_other_${unique}`, email: null },
      });

      try {
        const template = await prisma.template.findUnique({ where: { slug: "gift" } });
        assert.ok(template, "The database must be seeded with the Gift template.");

        const project = await prisma.project.create({
          data: {
            userId: owner.id,
            templateId: template.id,
            templateVersion: 1,
            title: `Integration test ${unique}`,
            slug: `integration-${unique}`,
            status: "PUBLISHED",
            publishedAt: new Date(),
            content: { message: "test" },
            theme: {},
            settings: {},
          },
        });

        const persisted = await prisma.project.findUnique({
          where: { id: project.id },
          include: { user: true, template: true },
        });
        assert.equal(persisted?.user.id, owner.id);
        assert.equal(persisted?.template.slug, "gift");
        assert.equal(assertProjectOwner(persisted, owner.id).id, project.id);
        assert.throws(() => assertProjectOwner(persisted, otherUser.id), ProjectNotFoundError);

        const publicProject = await findPublishedProjectBySlug(project.slug);
        assert.equal(publicProject?.template.slug, "gift");
        assert.equal(publicProject?.templateVersion, 1);
        assert.equal(await findPublishedProjectBySlug(`missing-${unique}`), null);
      } finally {
        await prisma.user.deleteMany({
          where: { id: { in: [owner.id, otherUser.id] } },
        });
      }
    });

    it("claims guest drafts once and retains their public slug across unpublish", async () => {
      const unique = randomUUID();
      const user = await prisma.user.create({ data: { clerkId: `integration_claim_${unique}`, email: null } });
      const tokenHash = `hash-${unique}`;
      const slug = `stable-${unique}`;
      let projectId;
      try {
        const template = await prisma.template.findUnique({ where: { slug: "gift" } });
        assert.ok(template, "The database must be seeded with the Gift template.");
        const project = await prisma.project.create({
          data: { templateId: template.id, templateVersion: 1, title: "Claimable draft", content: {}, theme: {}, settings: {}, guestTokenHash: tokenHash, guestExpiresAt: new Date(Date.now() + 60_000) },
        });
        projectId = project.id;
        const media = await prisma.mediaAsset.create({
          data: {
            projectId: project.id,
            guestTokenHash: tokenHash,
            guestExpiresAt: new Date(Date.now() + 60_000),
            publicId: `integration-${unique}`,
            secureUrl: `https://res.cloudinary.com/test/image/upload/integration-${unique}.jpg`,
            resourceType: "IMAGE",
            format: "jpg",
            fileSize: BigInt(1024),
          },
        });
        const claimed = await claimGuestProjectWithClient(prisma, { projectId: project.id, userId: user.id, tokenHash });
        const duplicateClaim = await claimGuestProjectWithClient(prisma, { projectId: project.id, userId: user.id, tokenHash });
        assert.equal(claimed, true);
        assert.equal(duplicateClaim, false);
        const claimedMedia = await prisma.mediaAsset.findUnique({ where: { id: media.id } });
        assert.equal(claimedMedia?.userId, user.id);
        assert.equal(claimedMedia?.guestTokenHash, null);

        assert.equal((await transitionProjectPublicationWithClient(prisma, { projectId: project.id, userId: user.id, slug, publish: true }))?.slug, slug);
        assert.equal((await transitionProjectPublicationWithClient(prisma, { projectId: project.id, userId: user.id, slug: "", publish: false }))?.status, "DRAFT");
        assert.equal((await transitionProjectPublicationWithClient(prisma, { projectId: project.id, userId: user.id, slug, publish: true }))?.slug, slug);
        assert.equal((await prisma.project.findUnique({ where: { id: project.id } }))?.slug, slug);
      } finally {
        await prisma.mediaAsset.deleteMany({ where: { publicId: `integration-${unique}` } });
        if (projectId) await prisma.project.deleteMany({ where: { id: projectId } });
        await prisma.user.deleteMany({ where: { id: user.id } });
      }
    });

    it("stores Clerk events once and does not reapply duplicate events", async () => {
      const unique = randomUUID();
      const eventId = `integration-event-${unique}`;
      const clerkId = `integration_clerk_${unique}`;
      const store = createPrismaClerkWebhookStore(prisma);

      try {
        const first = await processClerkWebhook(store, {
          eventId,
          eventType: "user.created",
          change: {
            kind: "upsert-user",
            user: {
              clerkId,
              email: `first-${unique}@example.test`,
              name: "First delivery",
              avatar: null,
            },
          },
        });
        const duplicate = await processClerkWebhook(store, {
          eventId,
          eventType: "user.updated",
          change: {
            kind: "upsert-user",
            user: {
              clerkId,
              email: `second-${unique}@example.test`,
              name: "Duplicate delivery",
              avatar: null,
            },
          },
        });

        const user = await prisma.user.findUnique({ where: { clerkId } });
        const eventCount = await prisma.webhookEvent.count({
          where: { provider: "clerk", eventId },
        });
        assert.deepEqual(first, { duplicate: false });
        assert.deepEqual(duplicate, { duplicate: true });
        assert.equal(user?.email, `first-${unique}@example.test`);
        assert.equal(eventCount, 1);
      } finally {
        await prisma.user.deleteMany({ where: { clerkId } });
        await prisma.webhookEvent.deleteMany({ where: { provider: "clerk", eventId } });
      }
    });

    it("activates a subscription from a paid order and records duplicate webhooks once", async () => {
      const unique = randomUUID();
      const user = await prisma.user.create({ data: { clerkId: `integration_payment_${unique}`, email: null } });
      const plan = await prisma.subscriptionPlan.create({
        data: { slug: `integration-${unique}`, name: "Integration", description: "Test plan", priceMinor: 500, currency: "USD", billingInterval: "MONTHLY", qrLimit: 2, features: {}, isActive: true },
      });
      const providerSubscriptionId = `sub_integration_${unique}`;
      const providerProductId = `mock_${plan.id}`;
      const eventId = `evt_invoice_${unique}`;
      const periodStart = new Date();
      const periodEnd = new Date(periodStart.getTime() + 2_592_000_000);
      const subscriptionData = {
        id: providerSubscriptionId,
        customer_id: `cus_${unique}`,
        product_id: providerProductId,
        plan_id: plan.id,
        amount: 500,
        currency: "usd",
        recurring_interval: "month",
        recurring_interval_count: 1,
        status: "active",
        current_period_start: periodStart.toISOString(),
        current_period_end: periodEnd.toISOString(),
        cancel_at_period_end: false,
      };
      try {
        await processPaymentWebhookWithClient(prisma, "mock", {
          eventId: `evt_subscription_${unique}`,
          eventType: "subscription.created",
          data: { kind: "SUBSCRIPTION_SYNC", customerExternalId: user.id, subscription: subscriptionData },
        });
        const paidOrder = {
          eventId,
          eventType: "order.paid",
          data: {
            kind: "PAYMENT_SUCCEEDED",
            customerExternalId: user.id,
            subscription: subscriptionData,
            order: { id: `ord_${unique}`, status: "paid", subscription_id: providerSubscriptionId, product_id: providerProductId, net_amount: 500, currency: "usd", created_at: new Date().toISOString() },
          },
        };
        assert.deepEqual(await processPaymentWebhookWithClient(prisma, "mock", paidOrder), { duplicate: false });
        assert.deepEqual(await processPaymentWebhookWithClient(prisma, "mock", paidOrder), { duplicate: true });
        const subscription = await prisma.subscription.findUnique({ where: { provider_providerSubscriptionId: { provider: "mock", providerSubscriptionId } }, include: { payments: true } });
        assert.ok(subscription);
        assert.equal(subscription?.status, "ACTIVE");
        assert.equal(subscription?.payments.length, 1);
        assert.equal(subscription?.payments[0].amountMinor, 500);

        await prisma.subscription.update({ where: { id: subscription.id }, data: { qrUsed: 1 } });
        const renewedStart = periodEnd;
        const renewedEnd = new Date(renewedStart.getTime() + 2_592_000_000);
        const renewalSubscription = { ...subscriptionData, current_period_start: renewedStart.toISOString(), current_period_end: renewedEnd.toISOString() };
        await processPaymentWebhookWithClient(prisma, "mock", {
          eventId: `evt_renewal_${unique}`,
          eventType: "order.paid",
          data: { kind: "PAYMENT_SUCCEEDED", customerExternalId: user.id, subscription: renewalSubscription, order: { id: `ord_renewal_${unique}`, status: "paid", subscription_id: providerSubscriptionId, product_id: providerProductId, net_amount: 500, currency: "usd", created_at: new Date().toISOString() } },
        });
        const renewed = await prisma.subscription.findUnique({ where: { id: subscription.id } });
        assert.equal(renewed?.qrUsed, 0);
        assert.equal(renewed?.currentPeriodStart?.getTime(), renewedStart.getTime());

        await processPaymentWebhookWithClient(prisma, "mock", {
          eventId: `evt_past_due_${unique}`,
          eventType: "subscription.past_due",
          data: { kind: "SUBSCRIPTION_SYNC", customerExternalId: user.id, subscription: { ...renewalSubscription, status: "past_due" } },
        });
        assert.equal((await prisma.subscription.findUnique({ where: { id: subscription.id } }))?.status, "PAST_DUE");
        await processPaymentWebhookWithClient(prisma, "mock", {
          eventId: `evt_cancel_${unique}`,
          eventType: "subscription.canceled",
          data: { kind: "SUBSCRIPTION_SYNC", customerExternalId: user.id, subscription: { ...renewalSubscription, status: "active", cancel_at_period_end: true } },
        });
        const scheduledCancel = await prisma.subscription.findUnique({ where: { id: subscription.id } });
        assert.equal(scheduledCancel?.status, "PAST_DUE");
        assert.equal(scheduledCancel?.cancelAtPeriodEnd, true);
        await processPaymentWebhookWithClient(prisma, "mock", {
          eventId: `evt_revoked_${unique}`,
          eventType: "subscription.revoked",
          data: { kind: "SUBSCRIPTION_SYNC", customerExternalId: user.id, subscription: { ...renewalSubscription, status: "canceled", current_period_end: new Date(Date.now() + 60_000).toISOString(), cancel_at_period_end: false } },
        });
        assert.equal((await prisma.subscription.findUnique({ where: { id: subscription.id } }))?.status, "CANCELLED");
        await processPaymentWebhookWithClient(prisma, "mock", {
          eventId: `evt_expired_${unique}`,
          eventType: "subscription.revoked",
          data: { kind: "SUBSCRIPTION_SYNC", customerExternalId: user.id, subscription: { ...renewalSubscription, status: "canceled", current_period_end: new Date(Date.now() - 60_000).toISOString(), cancel_at_period_end: false } },
        });
        assert.equal((await prisma.subscription.findUnique({ where: { id: subscription.id } }))?.status, "EXPIRED");
      } finally {
        await prisma.webhookEvent.deleteMany({ where: { provider: "mock", eventId: { in: [`evt_subscription_${unique}`, eventId, `evt_renewal_${unique}`, `evt_past_due_${unique}`, `evt_cancel_${unique}`, `evt_revoked_${unique}`, `evt_expired_${unique}`] } } });
        await prisma.user.deleteMany({ where: { id: user.id } });
        await prisma.subscriptionPlan.deleteMany({ where: { id: plan.id } });
      }
    });

    it("enforces QR allowance under concurrent requests and does not charge for an existing code", async () => {
      const unique = randomUUID();
      const user = await prisma.user.create({ data: { clerkId: `integration_qr_${unique}`, email: null } });
      const plan = await prisma.subscriptionPlan.create({
        data: { slug: `integration-qr-${unique}`, name: "QR integration", description: "Test plan", priceMinor: 0, currency: "USD", billingInterval: "MONTHLY", qrLimit: 2, features: {}, isActive: true },
      });
      const template = await prisma.template.findUnique({ where: { slug: "gift" } });
      assert.ok(template, "The database must be seeded with the Gift template.");
      const subscription = await prisma.subscription.create({
        data: { userId: user.id, planId: plan.id, provider: "mock", providerSubscriptionId: `sub_qr_${unique}`, status: "ACTIVE", currentPeriodStart: new Date(Date.now() - 60_000), currentPeriodEnd: new Date(Date.now() + 60_000) },
      });
      const projects = await Promise.all([0, 1, 2].map((index) => prisma.project.create({
        data: { userId: user.id, templateId: template.id, title: `QR ${index}`, slug: `qr-${index}-${unique}`, status: "PUBLISHED", publishedAt: new Date(), content: {}, theme: {}, settings: {} },
      })));
      const design = { foreground: "#111111", background: "#ffffff" };
      try {
        const outcomes = await Promise.allSettled(projects.map((project) => generateQrCodeWithClient(prisma, { userId: user.id, projectId: project.id, design })));
        const fulfilled = outcomes.filter((outcome) => outcome.status === "fulfilled");
        const rejected = outcomes.filter((outcome) => outcome.status === "rejected");
        assert.equal(fulfilled.length, 2);
        assert.equal(rejected.length, 1);
        assert.ok(rejected[0].reason instanceof QrAllowanceExceededError);
        const persistedSubscription = await prisma.subscription.findUnique({ where: { id: subscription.id } });
        assert.equal(persistedSubscription?.qrUsed, 2);
        assert.equal(await prisma.qRCode.count({ where: { userId: user.id } }), 2);
        assert.equal(await prisma.usageRecord.count({ where: { subscriptionId: subscription.id, usageType: "QR_GENERATED" } }), 2);

        const firstProjectId = fulfilled[0].value.qrCode.projectId;
        const repeated = await generateQrCodeWithClient(prisma, { userId: user.id, projectId: firstProjectId, design });
        assert.equal(repeated.created, false);
        assert.equal((await prisma.subscription.findUnique({ where: { id: subscription.id } }))?.qrUsed, 2);
      } finally {
        await prisma.user.deleteMany({ where: { id: user.id } });
        await prisma.subscriptionPlan.deleteMany({ where: { id: plan.id } });
      }
    });

    it("returns owner-scoped dashboard counts and usage history from persisted data", async () => {
      const unique = randomUUID();
      const user = await prisma.user.create({ data: { clerkId: `integration_dashboard_${unique}`, email: null } });
      const plan = await prisma.subscriptionPlan.create({ data: { slug: `integration-dashboard-${unique}`, name: "Dashboard", description: "Test plan", priceMinor: 0, currency: "USD", billingInterval: "MONTHLY", qrLimit: 2, features: {}, isActive: true } });
      const template = await prisma.template.findUnique({ where: { slug: "gift" } });
      assert.ok(template, "The database must be seeded with the Gift template.");
      try {
        const published = await prisma.project.create({ data: { userId: user.id, templateId: template.id, title: "Published dashboard project", slug: `dash-${unique}`, status: "PUBLISHED", publishedAt: new Date(), content: {}, theme: {}, settings: {} } });
        await prisma.project.create({ data: { userId: user.id, templateId: template.id, title: "Draft dashboard project", content: {}, theme: {}, settings: {} } });
        const subscription = await prisma.subscription.create({ data: { userId: user.id, planId: plan.id, provider: "mock", providerSubscriptionId: `sub_dash_${unique}`, status: "ACTIVE", currentPeriodStart: new Date(Date.now() - 1000), currentPeriodEnd: new Date(Date.now() + 60_000), qrUsed: 1 } });
        await prisma.qRCode.create({ data: { userId: user.id, projectId: published.id, code: `qr_dash_${unique}`, destinationUrl: `https://example.test/p/dash-${unique}`, designConfiguration: { foreground: "#111111", background: "#ffffff" } } });
        await prisma.usageRecord.create({ data: { userId: user.id, subscriptionId: subscription.id, usageType: "QR_GENERATED", referenceId: `dash-reference-${unique}` } });

        const overview = await getDashboardOverview(user.id, prisma);
        const usage = await getUsageSummary(user.id, {}, prisma);
        assert.deepEqual(overview.counts, { projects: 2, publishedWebsites: 1, qrCodes: 1 });
        assert.equal(overview.subscription?.qrUsed, 1);
        assert.equal(usage.plan?.qrLimit, 2);
        assert.equal(usage.percent, 50);
        assert.equal(usage.records.length, 1);
      } finally {
        await prisma.user.deleteMany({ where: { id: user.id } });
        await prisma.subscriptionPlan.deleteMany({ where: { id: plan.id } });
      }
    });
  },
);
