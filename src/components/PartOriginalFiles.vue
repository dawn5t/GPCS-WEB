<script setup>
import axios from 'axios';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({ partID: { type: Number, required: true }, sourceFiles: { type: Array, default: () => [] } });
const { locale } = useI18n();
const records = ref([]);
const loading = ref(false);
const failed = ref(false);
const downloading = ref(null);
const downloadFailed = ref(false);
let controller;
let generation = 0;
const copy = computed(() => locale.value === 'zh' ? {
    title: '上传原文件', empty: '这条记录尚无已归档的上传原文件。', loading: '正在读取原文件信息…',
    error: '原文件信息读取失败。', retry: '重试', download: '下载原文件', downloading: '正在下载…',
    downloadError: '下载失败，请重试。', note: '保留上传时的完整文件，内容可能包含此元件之外的序列和标注。',
} : {
    title: 'Original uploads', empty: 'No archived original upload is available for this record.', loading: 'Loading original uploads…',
    error: 'Unable to load original uploads.', retry: 'Retry', download: 'Download original', downloading: 'Downloading…',
    downloadError: 'Download failed. Please try again.', note: 'The complete uploaded file is preserved and may include sequences and annotations outside this part.',
});

async function load() {
    const current = ++generation;
    controller?.abort();
    controller = new AbortController();
    records.value = [];
    failed.value = false;
    downloadFailed.value = false;
    downloading.value = null;
    loading.value = props.sourceFiles.some(source => source?.uploadID);
    if (!loading.value) return;
    try {
        const response = await axios.get(`/api/part/${props.partID}/originals`, { signal: controller.signal });
        if (current === generation) records.value = response.data.items;
    } catch (error) {
        if (current === generation && !axios.isCancel(error)) failed.value = true;
    } finally {
        if (current === generation) loading.value = false;
    }
}

async function download(record) {
    if (downloading.value) return;
    const current = generation;
    downloading.value = record.uploadID;
    downloadFailed.value = false;
    let url;
    let anchor;
    try {
        const response = await axios.get(`/api/part/${props.partID}/originals/${encodeURIComponent(record.uploadID)}/download`, {
            responseType: 'blob', signal: controller.signal,
        });
        if (current !== generation) return;
        url = URL.createObjectURL(response.data);
        anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = record.filename;
        document.body.appendChild(anchor);
        anchor.click();
    } catch (error) {
        if (current === generation && !axios.isCancel(error)) downloadFailed.value = true;
    } finally {
        anchor?.remove();
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (current === generation) downloading.value = null;
    }
}

watch(() => [props.partID, props.sourceFiles], load, { immediate: true });
onBeforeUnmount(() => { generation += 1; controller?.abort(); });
</script>

<template>
    <section class="part-originals" aria-labelledby="part-originals-title">
        <h3 id="part-originals-title">{{ copy.title }}</h3>
        <p v-if="loading" role="status">{{ copy.loading }}</p>
        <p v-else-if="failed" role="alert">{{ copy.error }} <button type="button" @click="load">{{ copy.retry }}</button></p>
        <template v-else-if="records.length">
            <p>{{ copy.note }}</p>
            <ul>
                <li v-for="record in records" :key="record.uploadID">
                    <div class="part-originals__file"><span>{{ record.filename }}</span><small>{{ record.size.toLocaleString() }} B</small></div>
                    <button type="button" :disabled="!!downloading" @click="download(record)">
                        {{ downloading === record.uploadID ? copy.downloading : copy.download }}
                    </button>
                </li>
            </ul>
        </template>
        <p v-else>{{ copy.empty }}</p>
        <p v-if="downloadFailed" role="alert">{{ copy.downloadError }}</p>
    </section>
</template>

<style scoped>
.part-originals { margin-top: 2rem; padding-top: 1.25rem; border-top: 1px solid var(--gpcs-border, #ddd); }
.part-originals h3 { font-size: 1rem; }
.part-originals p, .part-originals small { color: var(--gpcs-text-muted, #666); }
.part-originals ul { list-style: none; padding: 0; }
.part-originals li { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .75rem 0; }
.part-originals__file { display: flex; flex-wrap: wrap; align-items: baseline; gap: .75rem; min-width: 0; overflow-wrap: anywhere; }
.part-originals button { flex-shrink: 0; }
@media (max-width: 520px) { .part-originals li { align-items: flex-start; flex-direction: column; } }
</style>
