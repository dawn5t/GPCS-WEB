<script>
import ReferenceList from './ReferenceList.vue';
import '@/assets/ReferenceListEdit.css';

export default {
    extends: ReferenceList,
    props: {
        modelValue: Array
    },
    computed: {
        idPlaceholder() {
            return function(referenceType) {
                switch (referenceType)
                {
                    case 'DOI':
                        return '1754-1611-3-4';
                    case 'link':
                        return 'BBa_J23100';
                    case 'internal':
                        return '1';
                    case 'database':
                        return '1';
                    default:
                        return '';
                }
            }
        },
        namespacePlaceholder() {
            return function(referenceType) {
                switch (referenceType)
                {
                    case 'DOI':
                        return '10.1186';
                    case 'link':
                        return 'https://parts.igem.org/Part:';
                    case 'internal':
                    case 'database':
                        return 'part';
                    default:
                        return '';
                }
            }
        },
        namespaceDelimiter() {
            return function(referenceType) {
                switch (referenceType)
                {
                    case 'DOI':
                        return '/';
                    default:
                        return ': ';
                }
            }
        },
    },
    data() {
        return {
            items: [],
            currentReference: null,
            showEditPanel: false,
            editingIndex: -1,
            newReference: false,
            errorMessage: '',
            internalNamespaces: [
                'context', 'experiment', 'method', 'part'
            ]
        }
    },
    emits: ['update:modelValue'],
    methods: {
        add(index = -1) {
            this.errorMessage = '';
            this.currentReference = { 
                type: 'DOI', namespace: '', ID: '', database: ''
            };
            this.editingIndex = index;
            this.newReference = true;
            this.showEditPanel = true;
        },
        edit(index) {
            this.errorMessage = '';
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
            if (referenceType == 'DOI' || referenceType == 'internal')
                reference.link = this.getUrlByReference(reference);
            else if (referenceType == 'link')
            {
                reference.namespace = this.getNamespaceByUrl(reference.link, 
                                                             referenceType);
                reference.ID = this.getIdByUrl(reference.link, referenceType);
            }
            if (reference.type == 'link' && !this.validateUrl(reference.link))
            {
                this.errorMessage = this.$t('referenceList.Invalid link specified');
                return;
            }
            if (!(reference.namespace))
            {
                this.errorMessage = this.$t('referenceList.Namespace is required');
                return;
            }
            if (!(reference.ID))
            {
                this.errorMessage = this.$t('referenceList.ID is required');
                return;
            }
            if (reference.type == 'database' && !reference.database)
            {
                this.errorMessage = this.$t('referenceList.Database name is required');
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
            this.errorMessage = '';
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
            let prefix = '', separator = '/';
            switch (reference.type)
            {
                case 'DOI':
                    prefix = 'https://dx.doi.org/';
                    break;
                case 'internal':
                    prefix = window.location.origin + '/';
                    break;
                case 'link':
                    separator = '';
                    break;
                default:
                    if (reference.link)
                        return reference.link;
            }
            return prefix + reference.namespace + separator + reference.ID;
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
            <span v-if="reference.type == 'internal' && 
                        reference.namespace in internalNamespaces">
                {{ $t('referenceList.namespaces.' + reference.namespace) }}
            </span>
            <span v-else>{{ reference.namespace }}</span>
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
    <div v-if="errorMessage" class="form-inlineAlert form-inlineAlert-error">
        {{ errorMessage }}
    </div>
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
    <div class="edit-reference-item" 
        v-if="currentReference.type != 'link' && 
              currentReference.type != 'internal'">
        <label for="reference-namespace">
            {{ $t('referenceList.Namespace') }}: 
        </label>
        <input type="text" id="reference-namespace" 
            v-model="currentReference.namespace" 
            :placeholder="namespacePlaceholder(currentReference.type)" />
    </div>
    <div class="edit-reference-item" v-if="currentReference.type == 'internal'">
        <label for="reference-namespace-internal">
            {{ $t('referenceList.Namespace') }}: 
        </label>
        <select id="reference-namespace-internal" 
            v-model="currentReference.namespace">
            <option v-for="namespace of internalNamespaces" :key="namespace" 
                :value="namespace">
                {{ $t('referenceList.namespaces.' + namespace) }}
            </option>
        </select>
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
