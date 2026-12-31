<script lang="ts">
  import type { PageProps } from "./$types";
  import { currentJstMonth } from "$lib/month";
  import { workerPayoutAccountHref } from "$lib/workerProfileRoute";

  let { data }: PageProps = $props();
  const currentMonth = $derived(currentJstMonth());
  const workHref = $derived(data.user ? "/work" : "/login");
  const selfSettlementHref = $derived(
    data.user ? `/settlements/${currentMonth}/${data.user.login}` : "/login",
  );
  const payoutAccountHref = $derived(
    data.user ? workerPayoutAccountHref(data.user.login) : "/login",
  );
</script>

<section class="page-heading">
  <p class="eyebrow">help</p>
  <h1>使い方</h1>
  <p>毎作業時の稼働記録と、月次の精算確認・確定申請を分けて確認できます。</p>
</section>

<section class="mb-8" aria-labelledby="daily-work-heading">
  <div class="mb-3">
    <p class="eyebrow">daily work</p>
    <h2 id="daily-work-heading">毎作業時の操作</h2>
    <p class="mt-1 text-slate-600">
      作業開始時と、休憩・中断・その日の作業を終えるたびに行う記録です。
    </p>
  </div>
  <div class="guide-grid">
    <article class="guide-card">
      <span class="step">1</span>
      <div>
        <h2>作業時間の計測を開始する</h2>
        <p>
          <a href={workHref}>稼働</a> でProject内Issueを選び、「計測を開始」を押します。同じIssueの二重開始はできませんが、別Issueは同時に開始できます。
          固定報酬のIssueでも、作業状況を把握するために稼働記録を入力してください。「報酬確認待ち」と表示されたら、作業を始める前に運営へご相談ください。
        </p>
      </div>
    </article>
    <article class="guide-card">
      <span class="step">2</span>
      <div>
        <h2>休憩・中断時に計測を停止する</h2>
        <p>
          休憩・中断・その日の作業を終えるときは「計測を停止」を押します。案件の途中でも停止できます。再開時に「計測を開始」を押すと、新しい稼働ログが追加され、同じ案件の作業時間が積み上がります。案件全体が終わったときの完了報告は別に行います。
        </p>
        <p>
          停止していないログは集計対象外になり、未精算予定として確認できます。
        </p>
      </div>
    </article>
    <article class="guide-card">
      <span class="step">3</span>
      <div>
        <h2>ログを修正する</h2>
        <p>
          押し忘れや時刻間違いがある場合は、対象Issueまたは対象ログから追加・修正・除外申請を出します。管理者が稼働時刻を確認して採否を決めた後、本人が月次確定申請します。修正申請の確認待ち中と月次確定申請済みのログは編集できません。間違った修正申請は、確認待ちの間なら申請履歴から取り消せます。
        </p>
        <p>
          稼働ログは更新日時が新しい5件を表示し、過去のログは展開して確認できます。Project内Issueも更新日時順で、完了済みIssueは最新1件を残して折りたたみます。月次確定申請に進める場合は、画面上部に案内とリンクが表示されます。
        </p>
      </div>
    </article>
    {#if data.settlementRuleV2Enabled}
      <article class="guide-card">
        <span class="step">4</span>
        <div>
          <h2>完了報告を出す</h2>
          <p>
            作業が終わり、管理者の完了確認を待つ場合は稼働画面で完了報告を出します。IssueがClosedかつStatusがDoneなら完了報告は不要です。未報告の固定報酬は、管理者が月次一覧の「精算月を指定」から計上する月を設定します。既存の完了報告があれば、その報告月を維持します。
          </p>
        </div>
      </article>
    {/if}
  </div>
</section>

<section class="mb-8" aria-labelledby="monthly-work-heading">
  <div class="mb-3">
    <p class="eyebrow">monthly settlement</p>
    <h2 id="monthly-work-heading">月次の操作</h2>
    <p class="mt-1 text-slate-600">
      その月の入力が終わった後に、内容を確認して確定申請します。
    </p>
  </div>
  <div class="guide-grid">
    <article class="guide-card">
      <span class="step">1</span>
      <div>
        <h2>精算を確認する</h2>
        <p>
          <a href={selfSettlementHref}>自分の精算</a> で月ごとの明細、稼働ログ、未精算予定、承認済みとの差分を確認します。
          作業が終わっているのに計測中のときは、稼働画面で計測を停止してください。実際の終了時刻と異なる場合は、稼働ログから修正を申請できます。稼働時刻の修正申請がある場合は、管理者が承認・却下するまでお待ちください。
        </p>
      </div>
    </article>
    <article class="guide-card">
      <span class="step">2</span>
      <div>
        <h2>月次を確定申請する</h2>
        <p>
          稼働入力と管理者による稼働時刻の確認が終わったら、本人が自分の精算ページで「月次確定申請をする」を押します。モーダルで金額を確認し、任意のコメントを入力して「この内容で月次確定申請」を押してください。その後、管理者が精算内容を承認します。申請後に稼働内容が変わった場合は再申請が必要です。
        </p>
        <p>
          申請時に運営への感想・要望・質問と、本人だけが読める振り返りを任意で残せます。申請後も月次承認前までは「コメントを編集」からモーダルを開き、コメントだけ修正できます。
        </p>
        <p>
          月次確定申請のあと、アンケートが未回答の方には回答画面が開きます。「回答を保存」で送信できます。「変更なしで閉じる」を選んでも申請は完了しています。精算対象がない月や承認・支払い後も、プロフィールの「現在の希望」から随時更新できます。
        </p>
      </div>
    </article>
    <article class="guide-card">
      <span class="step">3</span>
      <div>
        <h2>振込先情報を登録する</h2>
        <p>
          <a href={payoutAccountHref}>振込先情報</a>
          から宛名、郵便番号、住所、金融機関名、支店名、口座種別、7桁の口座番号、口座名義を登録します。支払い前に未登録だと精算画面で警告が表示されます。
        </p>
      </div>
    </article>
  </div>
</section>

<section class="panel" aria-label="画面ごとの確認内容">
  <div class="columns">
    <div>
      <h2>稼働画面</h2>
      <ul>
        <li>
          <a href={workHref}>稼働画面</a
          >ではProjectに登録され、自分にassigneeされているIssueを表示します。
        </li>
        <li>開始するとGitHub ProjectのStatusを作業中へ更新します。</li>
        <li>
          ログイン後は<a href="/letters">お手紙</a
          >から今月分と過去の配信分を読めます。本文の末尾からその月のアンケートに進めます。
        </li>
        <li>稼働中のIssueは上部に表示され、終了ボタンから完了できます。</li>
        <li>
          固定報酬Issueも状況把握のために記録してください。ログは参考表示、ハイブリッドIssueのログは時間精算に反映されます。
        </li>
      </ul>
    </div>
    <div>
      <h2>自分の精算</h2>
      <ul>
        {#if data.settlementRuleV2Enabled}
          <li>
            固定報酬は完了報告月、報告なしで管理者が完了確認したIssueは管理者の指定月に入ります。ハイブリッドの時間報酬は実際の稼働月に入り、月またぎログはJST月境界で分割します。
          </li>
        {:else}
          <li>Issueのclose月をJSTで判定して月次明細に入れます。</li>
        {/if}
        <li>
          明細にはProject名、Issue、報酬方式、固定報酬、稼働分、時間精算額、小計が表示されます。
        </li>
        <li>稼働ログでは開始・終了・稼働分・扱い・由来を確認できます。</li>
        <li>
          未close
          Issueや、closed済みでもStatusがDoneでないIssueは未精算予定に表示されます。
        </li>
        <li>
          月次確定申請を出すと、管理者がその月を承認できるようになります。申請後にログや修正申請の状態が変わった場合は再申請が必要です。
        </li>
      </ul>
    </div>
  </div>
</section>

<section class="panel">
  <h2>精算ルール</h2>
  <table>
    <tbody>
      <tr>
        <th>成果報酬</th>
        <td
          >StatusがDoneかつIssueがclosed済みのProject
          itemだけが対象です。関連PRの有無や状態は条件に含めません。</td
        >
      </tr>
      <tr>
        <th>精算月</th>
        <td>
          {#if data.settlementRuleV2Enabled}
            固定報酬は最新の有効な完了報告月です。報告なしで管理者が完了確認したIssueは管理者が月次一覧で指定した月となり、指定までは「精算月の指定待ち」です。時間報酬は実際の稼働月です。既存の報告月はIssueの完了確認が翌月になっても変わりません。
          {:else}
            IssueのclosedAtをJSTに変換した月です。稼働ログも紐づくIssueのclose月に入ります。
          {/if}
        </td>
      </tr>
      <tr>
        <th>時間精算</th>
        <td
          >報酬方式がハイブリッドのIssueだけ金額化します。ログごとに時間単価 ×
          稼働分 / 60 を四捨五入します。{data.settlementRuleV2Enabled
            ? "時間単価は最初の月次確定申請時に固定します。追加精算上限はIssue全期間・全作業者で共有します。承認済み額を確保し、残額を古い稼働月から充当します。超過分を減額した金額で申請・承認でき、実績時間と固定報酬は減りません。"
            : ""}</td
        >
      </tr>
      {#if data.settlementRuleV2Enabled}
        <tr>
          <th>追加支払い</th>
          <td>
            月次承認後にIssueがclosedかつStatusがDoneと確認された固定報酬は、元の完了報告月に帰属する追加支払いになります。管理者が個別に予定日を設定します。
          </td>
        </tr>
      {/if}
      <tr>
        <th>同時稼働</th>
        <td
          >複数Issueを同時に稼働した場合、それぞれのIssueに満額の稼働分を計上します。</td
        >
      </tr>
      <tr>
        <th>未終了ログ</th>
        <td
          >終了時刻がないログは集計対象外です。終了するか、必要に応じて修正申請を出します。</td
        >
      </tr>
      <tr>
        <th>税額</th>
        <td>税抜小計に消費税10%を加算して税込合計を表示します。</td>
      </tr>
    </tbody>
  </table>
</section>

<section class="panel">
  <h2>よくある確認</h2>
  <div class="faq-list">
    <article>
      <h3>Issueが稼働画面に出てこない</h3>
      <p>
        GitHub Project
        7に登録され、自分がassigneeになっているか確認します。登録やassigneeが正しいはずなのに表示されない場合は管理者に確認してください。
      </p>
    </article>
    <article>
      <h3>未精算予定に残っている</h3>
      <p>
        Issueが未close、またはclosed済みでもProjectのStatusがDoneではない場合は未精算予定に表示されます。精算対象に入れるにはIssueとProjectの状態を確認してください。
      </p>
    </article>
    <article>
      <h3>ログの時刻を直したい</h3>
      <p>
        対象Issueまたは対象ログから追加・修正・除外申請を出します。申請した内容は月次承認時に採否が決まります。
      </p>
    </article>
  </div>
</section>
