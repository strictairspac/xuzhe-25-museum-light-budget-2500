<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { fingerprint } from '../domain/ledger'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const revoked = computed(() => Boolean(signed.value?.revokedAt))
const stale = computed(() => {
  if (!run.value || signed.value) return false
  const ids = run.value.inputIds ?? []
  const inputs = app.state.items.filter(item => ids.includes(item.id))
  return inputs.length !== ids.length || fingerprint(inputs) !== run.value.fingerprint
})
function statusOf(runId: string) {
  const handoff = app.state.handoffs.find(item => item.runId === runId)
  return handoff?.revokedAt ? '已撤销' : handoff ? '已签发' : '待签发'
}
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证；已撤销的凭证仍可在此查询。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }} <StatusPill :tone="statusOf(row.id) === '待签发' ? 'neutral' : statusOf(row.id) === '已签发' ? 'good' : 'warn'">{{ statusOf(row.id) }}</StatusPill></strong>
            <small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="revoked ? 'warn' : signed ? 'good' : 'neutral'">{{ revoked ? '已撤销' : signed ? '已签发' : '待签发' }}</StatusPill></div>
          <template v-if="signed">
            <p class="signed-note">{{ signed.note }}<br /><small>签发于 {{ rowTime(signed.at) }}</small>
              <small v-if="signed.revokedAt"><br />撤销于 {{ rowTime(signed.revokedAt) }}，次日起的展日与曝量已释放，当日及此前照计。</small></p>
            <div class="actions action-row">
              <AppButton v-if="!revoked" :disabled="app.state.role !== 'reviewer'" @click="error = workspace.revoke(run.id)">撤销签发</AppButton>
              <AppButton :disabled="app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
            </div>
          </template>
          <template v-else>
            <label class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
            <div class="actions action-row">
              <AppButton primary :disabled="app.state.role !== 'reviewer' || stale" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            </div>
            <p v-if="stale" class="feedback" role="alert">测光或藏品记录已变动，这份草稿已过期，请回到{{ meta.modules[2] }}重算后再签发。</p>
          </template>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
