<script>
import '/src/assets/OperationEdit.css';

export default {
    data() {
        return {
            steps: [],
            selectedIndex: null,
        };
    },
    computed: {
        stepList: {
            get() {
                return this.steps.slice(0, -1);
            },
            set(newList) {
                this.steps.length = 0;
                if (newList && newList.length > 0)
                {
                    for (let step in newList)
                    {
                        this.steps.push({
                            name: step.name,
                            description: step.description
                        });
                    }
                }
                this.appendStep();
            }
        }
    },
    emits: [
        'changed'
    ],
    mounted() {
        this.appendStep();
    },
    methods: {
        appendStep() {
            this.steps.push({name: '', description: ''});
        },
        isEmptyStep(index) {
            return this.steps[index].name.length == 0 && 
                   this.steps[index].description.length == 0;
        },
        removeStep(index) {
            this.steps.splice(index, 1);
        },
        onStepNameChanged(index) {
            if (index + 1 == this.steps.length)
            {
                if (this.steps[index].name.length > 0)
                    this.appendStep();
            }
            else
            {
                if (this.isEmptyStep(index))
                    this.removeStep(index);
            }
            this.$emit('changed');
        },
        onStepDescriptionChanged(index) {
            if (index + 1 == this.steps.length)
            {
                if (this.steps[index].description.length > 0)
                    this.appendStep();
            }
            else
            {
                if (this.isEmptyStep(index))
                    this.removeStep(index);
            }
            this.$emit('changed');
        }
    }
}
</script>

<template>
<ol class="list-operation">
    <li v-for="(step, index) in steps" :key="index">
        <div class="list-step-name">
            <input class="input-step-name" type="text"
                v-model="step.name" :required="index + 1 < steps.length" 
                :placeholder="$t('method.operation.Step name')" 
                @change="onStepNameChanged(index)" />
        </div>
        <div class="list-step-description">
            <textarea class="input-step-description" 
                v-model="step.description" :required="index + 1 < steps.length" 
                :placeholder="$t('method.operation.Step description')" 
                @change="onStepDescriptionChanged(index)">
            </textarea>
        </div>
    </li>
</ol>
</template>
