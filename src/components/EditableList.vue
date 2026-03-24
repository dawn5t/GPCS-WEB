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
        addItems() {
            let input = prompt(this.$t("editableList.Enter new items (multiple values shall be separately quoted)"));
            input = input.trim();
            if (!input)
                return;

            if (input[0] == '"' && input[input.length - 1] == '"')
            {
                const items = this.parseQuotedValues(input);
                if (items.length == 0)
                    return;
                for (const item of items)
                {
                    if (this.items.includes(item))
                        alert(this.$t('editableList.Item _item_ already exists',
                                      {item: item}));
                    else
                        this.items.push(item);
                }
            }
            else
                this.items.push(input);
            
            this.selectedIndex = this.items.length - 1;
            this.$emit('update:modelValue', this.items);
        },
        editItem(index) {
            const newItem = prompt(this.$t("editableList.Edit an item"), 
                                   this.items[index]);
            if (!(newItem && newItem.trim()))
                return;
            if (this.items.includes(newItem) && this.items[index] !== newItem)
            {
                alert(this.$t('editableList.Item _item_ already exists', 
                              {item: newItem}));
                return;
            }
            this.items[index] = newItem;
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
            @click="selectItem(index)" @dblclick="editItem(index)">
            {{ item }}
        </li>
        </ul>
    </div>
    <div class="list-sidebar">
        <button type="button" @click="addItems">+</button>
        <button type="button" :disabled="selectedIndex == null" 
            @click="removeItem">
            &minus;
        </button>
    </div>
</div>
</template>
