<script>
import '/src/assets/EditableList.css'

export default {
    data() {
        return {
            items: [],
            selectedIndex: null,
            draftValue: '',
            draftMode: 'add',
            errorMessage: ''
        };
    },
    props: {
        modelValue: Array
    },
    emits: ['update:modelValue'], 
    methods: {
        commitDraft() {
            let input = this.draftValue.trim();
            if (!input)
                return;
            this.errorMessage = '';

            if (input[0] == '"' && input[input.length - 1] == '"')
            {
                const items = this.parseQuotedValues(input);
                if (items.length == 0)
                    return;
                for (const item of items)
                {
                    if (this.items.includes(item))
                        this.errorMessage = this.$t('editableList.Item _item_ already exists',
                                                    {item: item});
                    else
                        this.items.push(item);
                }
            }
            else if (this.draftMode === 'edit' && this.selectedIndex !== null)
            {
                if (this.items.includes(input) && this.items[this.selectedIndex] !== input)
                {
                    this.errorMessage = this.$t('editableList.Item _item_ already exists', 
                                                {item: input});
                    return;
                }
                this.items[this.selectedIndex] = input;
            }
            else
                this.items.push(input);
            
            this.selectedIndex = this.items.length - 1;
            this.draftValue = '';
            this.draftMode = 'add';
            this.errorMessage = '';
            this.$emit('update:modelValue', this.items);
        },
        parseQuotedValues(valueString) {
            let parsedItems = [];
            let inQuotes = false;
            let currentItem = '';
            for (let i = 0; i < valueString.length; i++)
            {
                if (valueString[i] === '"') {
                    if (inQuotes)
                    {
                        currentItem = currentItem.trim();
                        if (currentItem)
                            parsedItems.push(currentItem);
                        currentItem = '';
                        inQuotes = false;
                    }
                    else
                        inQuotes = true;
                } 
                else if (inQuotes)
                    currentItem += valueString[i];
            }
            return parsedItems;
        },
        removeItem() {
            if (this.selectedIndex !== null)
            {
                this.items.splice(this.selectedIndex, 1);
                this.selectedIndex = null;
                this.draftValue = '';
                this.draftMode = 'add';
                this.$emit('update:modelValue', this.items);
            }
        },
        selectItem(index) {
            this.selectedIndex = index;
        },
        prepareEdit(index) {
            this.selectedIndex = index;
            this.draftValue = this.items[index];
            this.draftMode = 'edit';
        },
        resetDraft() {
            this.draftValue = '';
            this.draftMode = 'add';
            this.errorMessage = '';
        }
    }, 
    mounted() {
        this.items = this.$props['modelValue'] || [];
    },
    watch: {
        modelValue(newValue) {
            this.items = newValue || [];
        }
    }
};
</script>

<template>
<div class="list-editable">
    <div class="list-container">
        <ul>
        <li v-for="(item, index) in items" :key="index"
            :class="{ selected: selectedIndex === index }"
            @click="selectItem(index)" @dblclick="prepareEdit(index)">
            {{ item }}
        </li>
        </ul>
    </div>
    <div class="list-sidebar">
        <button type="button" @click="commitDraft">+</button>
        <button type="button" :disabled="selectedIndex == null"
            @click="prepareEdit(selectedIndex)">
            {{ $t('referenceList.Edit') }}
        </button>
        <button type="button" :disabled="selectedIndex == null" 
            @click="removeItem">
            &minus;
        </button>
    </div>
</div>
<div v-if="errorMessage" class="form-inlineAlert form-inlineAlert-error">
    {{ errorMessage }}
</div>
<div class="list-editableDraft">
    <input type="text" v-model="draftValue"
        :placeholder="$t(draftMode === 'edit' ? 'editableList.Edit an item' : 'editableList.Enter new items (multiple values shall be separately quoted)')"
        @keydown.enter.prevent="commitDraft" />
    <button type="button" @click="commitDraft">
        {{ $t(draftMode === 'edit' ? 'referenceList.Confirm' : 'referenceList.Add') }}
    </button>
    <button v-if="draftMode === 'edit'" type="button" @click="resetDraft">
        {{ $t('referenceList.Cancel') }}
    </button>
</div>
</template>
