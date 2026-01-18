<script>
import '/src/assets/EditableList.css'

export default {
    data() {
        return {
            items: [],
            selectedIndex: null,
    };
    },
    props: {
        modelValue: Array
    },
    emits: ['update:modelValue'], 
    methods: {
        addItem() {
            const newItem = prompt(this.$t("editableList.Enter new item"));
            if (!(newItem && newItem.trim()))
                return;
            if (this.items.includes(newItem))
            {
                alert(this.$t('editableList.Item _item_ already exists', {item: newItem}));
                return;
            }
            this.items.push(newItem);
            this.selectedIndex = this.items.length - 1;
            this.$emit('update:modelValue', this.items);
        },
        removeItem() {
            if (this.selectedIndex !== null)
            {
                this.items.splice(this.selectedIndex, 1);
                this.selectedIndex = null;
                this.$emit('update:modelValue', this.items);
            }
        },
        selectItem(index) {
            this.selectedIndex = index;
        }
    }, 
    mounted() {
        this.items = this.$props['modelValue'];
    }
};
</script>

<template>
<div class="list-editable">
    <div class="list-container">
        <ul>
        <li v-for="(item, index) in items" :key="index"
            :class="{ selected: selectedIndex === index }"
            @click="selectItem(index)">
            {{ item }}
        </li>
        </ul>
    </div>
    <div class="list-sidebar">
        <button type="button" @click="addItem">+</button>
        <button type="button" @click="removeItem" :disabled="selectedIndex == null">&minus;</button>
    </div>
</div>
</template>
