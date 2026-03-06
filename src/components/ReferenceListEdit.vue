<script>
import ReferenceList from './ReferenceList.vue';
import '@/assets/ReferenceListEdit.css';

export default {
    extends: ReferenceList,
    props: {
        modelValue: Array
    },
    computed: {
        idPlaceholder(referenceType) {
            return function(referenceType) {
                if (referenceType == 'DOI')
                    return '1754-1611-3-4';
                if (referenceType == 'link')
                    return 'BBa_J23100';
                if (referenceType == 'database')
                    return '1';
                return '';
            }
        },
        namespacePlaceholder(referenceType) {
            return function(referenceType) {
                if (referenceType == 'DOI')
                    return '10.1186';
                if (referenceType == 'link')
                    return 'https://parts.igem.org/Part:';
                if (referenceType == 'database')
                    return 'part';
                return '';
            }
        },
        namespaceDelimiter() {
            return function(referenceType) {
                if (referenceType == 'DOI')
                    return '/';
                if (referenceType == 'link')
                    return '';
                return ':';
            }
        },
    },
    data() {
        return {
            items: [],
            currentReference: null,
            showEditPanel: false,
            editingIndex: -1,
            newReference: false
        }
    },
    emits: ['update:modelValue'],
    methods: {
        add(index = -1) {
            this.currentReference = { 
                type: 'DOI', namespace: '', ID: '', database: ''
            };
            this.editingIndex = index;
            this.newReference = true;
            this.showEditPanel = true;
        },
        edit(index) {
            const reference = this.items[index];
            this.currentReference = {
                type: reference.type,
                namespace: reference.namespace,
                ID: reference.ID, 
                database: reference.database, 
                link: this.getUrlByReference(reference)
            };
            this.editingIndex = index;
            this.newReference = false;
            this.showEditPanel = true;
        },
        remove(index) {
            this.items.splice(index, 1);
            this.$emit('update:modelValue', this.items);
        },
        save() {
            let reference = this.currentReference;
            const referenceType = reference.type;
            if (!referenceType)
                return;
            if (referenceType == 'DOI')
                reference.link = this.getUrlByReference(reference);
            else if (referenceType == 'link')
            {
                reference.namespace = this.getNamespaceByUrl(reference.link, 
                                                             referenceType);
                reference.ID = this.getIdByUrl(reference.link, referenceType);
            }
            if (reference.type == 'link' && !this.validateUrl(reference.link))
            {
                alert(this.$t('referenceList.Invalid link specified'));
                return;
            }
            if (!(reference.namespace))
            {
                alert(this.$t('referenceList.Namespace is required'));
                return;
            }
            if (!(reference.ID))
            {
                alert(this.$t('referenceList.ID is required'));
                return;
            }
            if (reference.type == 'database' && !reference.database)
            {
                alert(this.$t('referenceList.Database name is required'));
                return;
            }

            reference = {...reference};
            if (this.editingIndex >= 0)
            {
                if (this.newReference)
                    this.items.splice(this.editingIndex + 1, 0, reference);
                else
                    this.items[this.editingIndex] = reference;
            }
            else
                this.items.push(reference);

            this.$emit('update:modelValue', this.items);
            this.showEditPanel = false;
        },
        validateUrl(url) {
            try {
                new URL(url);
                return true;
            } catch {
                return false;
            }
        },
        getNamespaceByUrl(url, referenceType) {
            if (url.includes('doi.org/') && referenceType == 'DOI')
            {
                const DOI = url.slice(url.lastIndexOf('doi.org/') + 8);
                if (DOI.includes('/'))
                    return DOI.slice(0, DOI.indexOf('/'));
            }
            if (url.includes('/'))
                return url.slice(0, url.lastIndexOf('/') + 1);
            return '';
        },
        getIdByUrl(url, referenceType) {
            if (url.includes('doi.org/') && referenceType == 'DOI')
            {
                const DOI = url.slice(url.lastIndexOf('doi.org/') + 8);
                if (DOI.includes('/'))
                    return DOI.slice(DOI.indexOf('/') + 1);
            }
            if (url.includes('/'))
                return url.slice(url.lastIndexOf('/') + 1);
            return '';
        },
        getUrlByReference(reference) {
            if (reference.link)
                return reference.link;
            if (reference.type == 'DOI')
                return 'https://dx.doi.org/' + 
                       reference.namespace + '/' + reference.ID;
            if (reference.type == 'link')
                return reference.namespace + reference.ID;
            return '';
        }
    },
    watch: {
        modelValue(newList) {
            this.items = newList || [];
        },
        references(newList) {
            this.items = newList || [];
        }
    }
}
</script>

<template>
<ol class="list-reference">
    <li v-for="(reference, index) in items" :key="index">
        <span>{{ prefix(reference.type) }} </span>
        <a target="_blank" :href="getUrlByReference(reference)">
            <span>{{ reference.namespace }}</span>
            <span>{{ namespaceDelimiter(reference.type) }}</span>
            <span>{{ reference.ID }}</span>
        </a>
        <button type="button" class="list-item-button" @click="add(index)">
            {{ $t('referenceList.Add') }}
        </button>
        <button type="button" class="list-item-button" @click="remove(index)">
            {{ $t('referenceList.Remove') }}
        </button>
        <button type="button" class="list-item-button" @click="edit(index)">
            {{ $t('referenceList.Edit') }}
        </button>
    </li>
    <li v-if="items.length == 0">
        <span>{{ $t('referenceList.(No reference yet)') }}</span>
        <button type="button" class="list-item-button" @click="add">
            {{ $t('referenceList.Add') }}
        </button>
    </li>
</ol>
<div>
</div>

<form class="edit-reference" v-if="showEditPanel" @submit.prevent>
    <div class="edit-reference-item">
        <label for="reference-type">{{ $t('referenceList.Type') }}: </label>
        <select id="reference-type" v-model="currentReference.type">
            <option v-for="(_, type) in prefixMap" :key="type" :value="type">
                {{ $t('referenceList.types.' + this.prefixMap[type]) }}
            </option>
        </select>
    </div>
    <div class="edit-reference-item" v-if="currentReference.type == 'database'">
        <label for="reference-databaseType">
            {{ $t('referenceList.Database name') }}: 
        </label>
        <input type="text" id="reference-databaseType" 
            v-model="currentReference.database" placeholder="LabDatabase" />
    </div>
    <div class="edit-reference-item" v-if="currentReference.type != 'link'">
        <label for="reference-namespace">
            {{ $t('referenceList.Namespace') }}: 
        </label>
        <input type="text" id="reference-namespace" 
            v-model="currentReference.namespace" 
            :placeholder="namespacePlaceholder(currentReference.type)" />
    </div>
    <div class="edit-reference-item" v-if="currentReference.type != 'link'">
        <label for="reference-ID">{{ $t('referenceList.ID') }}: </label>
        <input type="text"  id="reference-ID" 
            v-model="currentReference.ID" 
            :placeholder="idPlaceholder(currentReference.type)" />
    </div>
    <div class="edit-reference-item" v-if="currentReference.type == 'link'">
        <label for="reference-link">{{ $t('referenceList.Web link') }}: </label>
        <input type="text" id="reference-link" 
            v-model="currentReference.link" 
            placeholder="https://parts.igem.org/Part:BBa_J23100" />
    </div>
    
    <div>
        <button class="list-item-button edit-reference-button" type="button" 
            @click="save">
            {{ $t('referenceList.Confirm') }}
        </button>
        <button class="list-item-button edit-reference-button" type="button" 
            @click="showEditPanel = false">
            {{ $t('referenceList.Cancel') }}
        </button>
    </div>
</form>
</template>