<script>

import { marked } from 'marked';
import '/src/assets/OperationView.css';

export default {
    props: {
        operations: Object
    },
    computed: {
        markdown() {
            return function(text) {
                return marked.parse(text);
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
