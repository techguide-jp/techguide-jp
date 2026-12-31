<script lang="ts">
  import { onMount } from "svelte";
  import { adminViewHref } from "$lib/adminViewHref";
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "$app/forms";
  import ActionSubmit from "$lib/components/ActionSubmit.svelte";
  import { todayJst, formatMonthLabel } from "$lib/month";
  import { formatDate } from "$lib/format";
  import { PAYMENT_COMMENT_MAX_LENGTH } from "$lib/paymentComment";
  import type { MonthlyPaymentView } from "$lib/server/payments/paymentTypes";

  type Props = {
    payment: MonthlyPaymentView;
    amount: string | null;
    paymentEditable: boolean;
    isAdmin: boolean;
    message?: string;
    paymentInput?: { paidOn: string; paymentComment: string };
    pendingAction: string | null;
    enhanceAction: (name: string) => SubmitFunction;
  };

  let {
    payment,
    amount,
    paymentEditable,
    isAdmin,
    message,
    paymentInput,
    pendingAction,
    enhanceAction,
  }: Props = $props();

  const isPaid = $derived(payment.status === "paid");

  let confirmDialog = $state<HTMLDialogElement>();
  let cancelButton = $state<HTMLElement>();
  let version = $state("");
  let confirmingDate = $state<string | null>(null);
  let interactive = $state(false);
  onMount(() => {
    interactive = true;
  });

  const enhanceRevert: SubmitFunction = (input) => {
    const handleResult = enhanceAction("revert-payment")(input);
    return async (opts) => {
      if (typeof handleResult === "function") await handleResult(opts);
      confirmDialog?.close();
    };
  };

  // bind:valueでhydration前の入力を引き継ぎ、失敗時はサーバーが返した入力を復元する。
  let paidOnInput = $derived(paymentInput?.paidOn ?? todayJst());
  let paymentCommentInput = $derived(paymentInput?.paymentComment ?? "");
</script>

<section class="panel">
  {#if message}
    <p class="notice" role="status">{message}</p>
  {/if}

  <div class="payment-heading">
    <h2>支払い</h2>
    <span class="payment-badge {isPaid ? 'paid' : 'unpaid'}">
      {isPaid ? "支払い済み" : "未処理"}
    </span>
  </div>

  <dl class="profile-details profile-details-clean">
    <div>
      <dt>支払い予定日</dt>
      <dd>
        {formatDate(payment.scheduledDate)}
        {#if payment.scheduledDateIsDefault}
          <small class="muted">自動設定（対象月の翌月14日）</small>
        {/if}
      </dd>
    </div>
    {#if isPaid}
      <div>
        <dt>支払日</dt>
        <dd>{formatDate(payment.paidOn)}</dd>
      </div>
      {#if payment.paymentComment}
        <div>
          <dt>作業者へのコメント</dt>
          <dd class="payment-comment">{payment.paymentComment}</dd>
        </div>
      {/if}
    {/if}
  </dl>

  {#if isAdmin}
    <div class="payment-admin">
      <div class="payment-action-group">
        <h3>支払い状態</h3>
        {#if isPaid}
          <button
            type="button"
            class="button danger"
            disabled={!interactive || !!pendingAction || !payment.version}
            onclick={() => {
              version = payment.version ?? "";
              confirmingDate = payment.paidOn;
              confirmDialog?.showModal();
              cancelButton?.focus();
            }}
          >
            未処理に戻す
          </button>
          <dialog
            class="modal revert-dialog"
            bind:this={confirmDialog}
            aria-labelledby="revert-confirm-title"
            oncancel={(event) => {
              if (pendingAction) event.preventDefault();
            }}
          >
            <div class="modal-header">
              <h2 id="revert-confirm-title">未処理に戻す</h2>
              <button
                class="icon-button"
                type="button"
                aria-label="閉じる"
                disabled={!!pendingAction}
                onclick={() => confirmDialog?.close()}
              >
                ×
              </button>
            </div>
            <p class="revert-target">
              <strong
                >{payment.assigneeLogin} さん&emsp;{formatMonthLabel(
                  payment.month,
                )}分</strong
              ><br />
              支払日 {formatDate(confirmingDate)}{#if amount}&emsp;税込 {amount}{/if}
            </p>
            <p>
              支払い済みの登録を取り消し、未処理に戻します。支払日と作業者へのコメントは削除されます。支払い予定日は残ります。
            </p>
            <form
              method="POST"
              action={adminViewHref("?/revertPayment")}
              use:enhance={enhanceRevert}
            >
              <input type="hidden" name="version" value={version} />
              <div class="modal-actions">
                <button
                  class="button secondary ghost"
                  type="button"
                  bind:this={cancelButton}
                  disabled={!!pendingAction}
                  onclick={() => confirmDialog?.close()}
                >
                  キャンセル
                </button>
                <ActionSubmit
                  actionName="revert-payment"
                  {pendingAction}
                  label="未処理に戻す"
                  pendingLabel="取り消し中..."
                  variant="danger"
                />
              </div>
            </form>
          </dialog>
        {:else if paymentEditable}
          <form
            method="POST"
            action={adminViewHref("?/markPaid")}
            use:enhance={enhanceAction("mark-paid")}
            class="payment-form"
          >
            <label>
              支払日
              <input
                type="date"
                name="paidOn"
                max={todayJst()}
                bind:value={paidOnInput}
                required
              />
            </label>
            <small
              >今後の振り込みは<a href="#payment-schedule">支払い予定日</a
              >に登録してください。</small
            >
            <label class="payment-comment-input">
              作業者へのコメント（任意）
              <textarea
                name="paymentComment"
                rows="4"
                maxlength={PAYMENT_COMMENT_MAX_LENGTH}
                bind:value={paymentCommentInput}
                aria-describedby="payment-comment-help"></textarea>
              <small id="payment-comment-help">
                このコメントは対象の作業者本人に表示されます。最大2,000文字。
              </small>
            </label>
            <p class="payment-check">
              <strong
                >{payment.assigneeLogin} さん {formatMonthLabel(
                  payment.month,
                )}分{#if amount}
                  税込 {amount}{/if}</strong
              ><br />{formatDate(paidOnInput)} の支払い済みとして記録し、本人への完了通知を作成します。
            </p>
            <ActionSubmit
              actionName="mark-paid"
              {pendingAction}
              label="支払い済みにする"
              pendingLabel="登録中..."
            />
          </form>
        {:else}
          <p class="muted">
            承認後に内容が変更されています。再承認後に支払い状態を更新できます。
          </p>
        {/if}
      </div>

      {#if paymentEditable}
        <div class="payment-action-group">
          <h3>支払い予定日</h3>
          <form
            method="POST"
            action={adminViewHref("?/updatePaymentSchedule")}
            use:enhance={enhanceAction("update-payment-schedule")}
            class="payment-form"
          >
            <label>
              予定日
              <input
                type="date"
                id="payment-schedule"
                name="scheduledDate"
                value={payment.customScheduledDate ?? ""}
                placeholder={payment.scheduledDate}
              />
            </label>
            <ActionSubmit
              actionName="update-payment-schedule"
              {pendingAction}
              label="予定日を保存"
              pendingLabel="保存中..."
              variant="secondary"
            />
            <small class="muted"
              >空欄で保存すると、自動設定（翌月14日）に戻ります。</small
            >
          </form>
        </div>
      {/if}
    </div>
  {/if}
</section>

<style>
  .revert-dialog {
    position: fixed;
    inset: 0;
    margin: auto;
    width: min(28rem, calc(100% - 2rem));
    color: inherit;
  }
  .revert-target {
    overflow-wrap: anywhere;
    padding-block: 0.75rem;
    line-height: 1.75;
  }
  .revert-dialog::backdrop {
    background: rgb(15 23 42 / 0.5);
  }
  .payment-check {
    overflow-wrap: anywhere;
    background: #f0fdfa;
    border-inline-start: 3px solid #00786f;
    padding: 0.75rem;
  }
</style>
