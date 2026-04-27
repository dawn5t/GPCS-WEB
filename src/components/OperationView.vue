<script>

import { marked } from 'marked';
import '/src/assets/OperationView.css';

function escapeHtml(text) {
    return text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

export default {
    props: {
        operations: Object
    },
    computed: {
        markdown() {
            return function(text) {
                // Escape raw HTML before markdown parsing to prevent unsafe HTML injection.
                return marked.parse(escapeHtml(text || ''));
            }
        }
    }
}
</script>

<template>
<div class="operation-view">
    <ol class="operation-list">
        <li v-for="(step, index) in operations">
            <div>{{ step.name }}</div>
            <div class="operation-description" v-html="markdown(step.description)"></div>
        </li>
    </ol>
</div>
</template>
