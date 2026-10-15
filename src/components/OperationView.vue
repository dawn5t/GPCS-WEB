<script>

import { renderSafeNote } from '@/utils/safeRichText.js';
import '/src/assets/OperationView.css';

export default {
    props: {
        operations: [Array, Object]
    },
    computed: {
        markdown() {
            return function(text) {
                return renderSafeNote(text);
            }
        }
    }
}
</script>

<template>
<div class="operation-view">
    <ol class="operation-list">
        <li v-for="(step, index) in operations" :key="index">
            <h3 class="operation-name">{{ step.name }}</h3>
            <div class="operation-description" v-html="markdown(step.description)"></div>
        </li>
    </ol>
</div>
</template>
