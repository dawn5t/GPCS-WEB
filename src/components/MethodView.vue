<script>

import { marked } from 'marked';
import '/src/assets/MethodView.css';

export default {
    props: {
        method: Object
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
<ul v-if="method" class="method-view">
    <li v-if="method.name">
        <span>{{ $t('methodView.Name') }}: </span>
        <span>{{ method.name }}</span>
    </li>
    <li v-if="method.date">
        <span>{{ $t('methodView.Date') }}: </span>
        <span>{{ method.date }}</span>
    </li>
    <li v-if="method.name">
        <span>{{ $t('methodView.Author') }}: </span>
        <span>{{ method.author }}</span>
    </li>
    <li v-if="method.operations">
        <div>{{ $t('methodView.Operations') }}:</div>
        <ol class="method-operations">
            <li v-for="(step, index) in method.operations">
                <div>{{ step.name }}</div>
                <div class="method-description" v-html="markdown(step.description)"></div>
            </li>
        </ol>
    </li>
</ul>
</template>
