"use client";

// Dev-only showcase of the renovation UI kit. Demo copy is hard-coded on
// purpose: this page is not shipped (see page.tsx) and is never translated.
import { useState } from "react";
import { Search, Plus, ArrowRight, Heart, ShieldCheck, Mail } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  Select,
  Skeleton,
  SkeletonText,
  Spinner,
  Tabs,
  Textarea,
  useToast,
} from "@/components/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import styles from "./showcase.module.css";

const fakeError = (status: number, serverMessage?: string) => Object.assign(new Error("demo"), { status, serverMessage });

function ApiDemo() {
  const missing = useQuery({ queryKey: ["dev", "missing"], queryFn: () => api.get("/catalog/services/00000000-0000-0000-0000-000000000000"), retry: false });
  const fail = useMutation({ mutationFn: async (err: Error) => { throw err; } });
  return (
    <div className={styles.cardGrid}>
      <Card padding="none">
        {missing.isPending ? <LoadingState size="inline" /> : missing.isError ? (
          <ApiErrorState size="inline" error={missing.error} onRetry={() => missing.refetch()} retrying={missing.isFetching} />
        ) : <EmptyState size="inline" title="Loaded" />}
      </Card>
      {[0, 500, 503, 404].map((status) => (
        <Card key={status} padding="none">
          <ApiErrorState size="inline" error={fakeError(status)} onRetry={() => undefined} />
        </Card>
      ))}
      <Card>
        <div className={styles.row}>
          <Button size="sm" variant="secondary" onClick={() => fail.mutate(fakeError(0))}>Mutation: offline</Button>
          <Button size="sm" variant="secondary" onClick={() => fail.mutate(fakeError(500))}>Mutation: 500</Button>
          <Button size="sm" variant="secondary" onClick={() => fail.mutate(fakeError(409, "Order already accepted"))}>Mutation: 409</Button>
          <Button size="sm" variant="secondary" onClick={() => fail.mutate(fakeError(401))}>Mutation: 401</Button>
        </div>
      </Card>
    </div>
  );
}

const SWATCHES = [
  ["--primary", "Primary"],
  ["--primary-hover", "Hover"],
  ["--color-brand-500", "Bright"],
  ["--primary-subtle", "Subtle"],
  ["--color-brand-800", "On subtle"],
  ["--ink", "Ink"],
  ["--ink-soft", "Ink soft"],
  ["--border-default", "Border"],
  ["--bg-app", "App bg"],
  ["--success", "Success"],
  ["--warning", "Warning"],
  ["--danger", "Danger"],
  ["--info", "Info"],
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

export default function UiKitShowcase() {
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const fakeSave = () => {
    setSaving(true);
    window.setTimeout(() => {
      setSaving(false);
      setConfirmOpen(false);
      toast.show({ tone: "success", title: "Order cancelled", message: "The provider has been notified." });
    }, 1200);
  };

  return (
    <main className={`wg-container ${styles.page}`}>
      <header className={styles.intro}>
        <Badge tone="brand">Dev only</Badge>
        <h1 className={styles.h1}>WorkGo UI kit</h1>
        <p className={styles.lead}>
          Components in <code>src/components/ui</code>. Every colour comes from tokens in <code>globals.css</code>.
        </p>
      </header>

      <Section title="Colour tokens">
        <div className={styles.swatches}>
          {SWATCHES.map(([token, name]) => (
            <div key={token} className={styles.swatch}>
              <span className={styles.swatchColor} style={{ background: `var(${token})` }} />
              <span className={styles.swatchName}>{name}</span>
              <code className={styles.swatchToken}>{token}</code>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Button">
        <div className={styles.row}>
          <Button>Continue</Button>
          <Button variant="dark">Join WorkGo</Button>
          <Button variant="secondary">Cancel</Button>
          <Button variant="ghost" leftIcon={<Heart size={16} />}>Save</Button>
          <Button variant="danger">Delete</Button>
          <Button variant="link" rightIcon={<ArrowRight size={16} />}>View all</Button>
        </div>
        <div className={styles.row}>
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg" rightIcon={<ArrowRight size={18} />}>Large</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <Button variant="secondary" leftIcon={<Plus size={16} />}>New service</Button>
        </div>
      </Section>

      <Section title="Input · Select · Textarea">
        <div className={styles.formGrid}>
          <Input label="Email" type="email" placeholder="you@example.com" leftIcon={<Mail size={16} />} hint="We never share your email." />
          <Input label="Service title" required defaultValue="I" error="Title must be at least 15 characters." />
          <Select
            label="Category"
            placeholder="Choose a category"
            options={[
              { value: "design", label: "Graphic design" },
              { value: "it", label: "Programming & IT" },
              { value: "cleaning", label: "Cleaning" },
            ]}
          />
          <Input label="Disabled" disabled defaultValue="Read only value" />
          <Input size="lg" placeholder="Search for any service…" leftIcon={<Search size={18} />} aria-label="Search" />
          <Textarea label="Description" placeholder="Tell buyers what you will deliver" hint="0 / 1200" />
        </div>
      </Section>

      <Section title="Card · Badge">
        <div className={styles.cardGrid}>
          <Card>
            <CardHeader title="Order #1042" description="Logo design · Basic" action={<Badge tone="warning" dot>In progress</Badge>} />
            <p className={styles.muted}>Due in 2 days. The provider delivered a first draft.</p>
          </Card>
          <Card interactive tabIndex={0}>
            <CardHeader title="Interactive card" description="Hover or focus me" />
            <div className={styles.row}>
              <Badge tone="brand" icon={<ShieldCheck />}>Verified</Badge>
              <Badge tone="info">Online</Badge>
              <Badge tone="warning">Onsite</Badge>
            </div>
          </Card>
          <Card>
            <CardHeader title="All badge tones" />
            <div className={styles.row}>
              <Badge>Neutral</Badge>
              <Badge tone="brand">Brand</Badge>
              <Badge tone="success" dot>Completed</Badge>
              <Badge tone="warning" dot>Pending</Badge>
              <Badge tone="danger" dot>Disputed</Badge>
              <Badge tone="info">Info</Badge>
              <Badge tone="dark">New</Badge>
              <Badge size="sm" tone="brand">Small</Badge>
            </div>
          </Card>
        </div>
      </Section>

      <Section title="Tabs">
        <Card>
          <Tabs
            ariaLabel="Order status"
            items={[
              { value: "active", label: "Active", count: 3 },
              { value: "delivered", label: "Delivered", count: 1 },
              { value: "completed", label: "Completed", count: 12 },
              { value: "cancelled", label: "Cancelled", disabled: true },
            ]}
            panels={{
              active: <p className={styles.muted}>3 active orders.</p>,
              delivered: <p className={styles.muted}>1 order waiting for your review.</p>,
              completed: <EmptyState size="inline" title="No completed orders yet" />,
            }}
          />
        </Card>
      </Section>

      <Section title="Modal · Toast">
        <div className={styles.row}>
          <Button variant="secondary" onClick={() => setModalOpen(true)}>Open modal</Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>Cancel order…</Button>
          <Button variant="ghost" onClick={() => toast.show({ message: "Link copied to clipboard." })}>Info toast</Button>
          <Button variant="ghost" onClick={() => toast.show({ tone: "warning", message: "Your session expires in 5 minutes." })}>Warning toast</Button>
          <Button variant="ghost" onClick={() => toast.show({ tone: "danger", title: "Payment failed", message: "Your card was declined." })}>Error toast</Button>
        </div>
        <Modal
          open={modalOpen}
          onOpenChange={setModalOpen}
          title="Request a revision"
          description="Tell the provider exactly what to change."
          footer={
            <>
              <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button onClick={() => setModalOpen(false)}>Send request</Button>
            </>
          }
        >
          <Textarea label="What should change?" placeholder="e.g. Make the logo text bolder" />
        </Modal>
        <Modal
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          size="sm"
          dismissible={!saving}
          title="Cancel this order?"
          description="A cancellation fee of 10% may apply. This can’t be undone."
          footer={
            <>
              <Button variant="secondary" disabled={saving} onClick={() => setConfirmOpen(false)}>Keep order</Button>
              <Button variant="danger" loading={saving} onClick={fakeSave}>Cancel order</Button>
            </>
          }
        />
      </Section>

      <Section title="Loading · Empty · Error">
        <div className={styles.cardGrid}>
          <Card padding="none">
            <LoadingState size="inline" />
          </Card>
          <Card padding="none">
            <EmptyState
              size="inline"
              title="No saved services"
              description="Tap the heart on a service to keep it here."
              action={<Button size="sm">Browse services</Button>}
            />
          </Card>
          <Card padding="none">
            <ErrorState
              size="inline"
              retrying={retrying}
              onRetry={() => {
                setRetrying(true);
                window.setTimeout(() => setRetrying(false), 1200);
              }}
            />
          </Card>
          <Card padding="none">
            <ErrorState size="inline" offline onRetry={() => undefined} />
          </Card>
        </div>
      </Section>

      <Section title="API errors (react-query)">
        <ApiDemo />
      </Section>

      <Section title="Skeleton · Spinner">
        <div className={styles.cardGrid}>
          {[0, 1, 2].map((i) => (
            <Card key={i} padding="none">
              <Skeleton height={160} radius={0} />
              <div className={styles.skeletonBody}>
                <div className={styles.row}>
                  <Skeleton circle width={28} height={28} />
                  <Skeleton width="40%" height={12} />
                </div>
                <SkeletonText lines={2} />
                <Skeleton width="30%" height={14} />
              </div>
            </Card>
          ))}
          <Card>
            <div className={styles.row}>
              <Spinner size={16} />
              <Spinner />
              <Spinner size={32} />
            </div>
          </Card>
        </div>
      </Section>
    </main>
  );
}
