<script>
import axios from 'axios';
import { use as echartsUse } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { TreeChart } from 'echarts/charts';
import VChart from 'vue-echarts';

echartsUse([CanvasRenderer, TreeChart]);

export default {
    data() {
        return {
            context: {},
            chartOption: {
                series: {
                    type: 'tree', 
                    orient: 'vertical',
                    top: '30px',
                    edgeShape: 'polyline',
                    initialTreeDepth: 3,
                    label: {
                        position: 'top', 
                        align: 'center',
                        fontSize: 12
                    },
                    symbolSize: 16,
                    data: []
                }
            }
        };
    },
    created() {
        this.fetchItem();
    },
    components: {
        VChart
    },
    props: {
        ID: String
    },
    methods: {
        loadChartData(unit) {
            const specificUnitTypes = [
                'replication', 'transcription', 'translation'
            ]
            let unitName = unit.name;
            if (specificUnitTypes.includes(unit.type))
                unitName = unit.type[0].toUpperCase() + unit.type.slice(1); 
            
            let children = [];
            if (unit.subunits) {
                for (let i=0; i<unit.subunits.length; i++)
                    children.push(this.loadChartData(unit.subunits[i]));
            }
            
            return {name: unitName, children: children};
        },
        async fetchItem() {
          try {
              const response = await axios.get('/api/context/detail/' + 
                                               this.$props['ID']);
              this.context = response.data;
              if (this.context && this.context.unit)
                  this.chartOption.series.data.push(this.loadChartData(this.context.unit));
          } catch (error) {
              console.error('Error fetching context:', error);
          }
        }
    }
};
</script>

<template>
<div>
    <div class="title-component">
        <h3>
            <span>Context: </span>
            <span class="title-itemName">{{ context.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>ID: </span>
            <span>{{ context.ID }}</span>
        </li>
        <li>
            <span>Type: </span>
            <span>{{ context.type }}</span>
        </li>
        <li>
            <span>Host: </span>
            <span>{{ context.host }}</span>
        </li>
        <li>
            <span>Features:</span>
            <v-chart class="chart" :option="chartOption" autoresize />
        </li>
        <li>
            <span>Reference: </span>
            <ol class="list-reference">
                <li v-for="reference in context.references" :key="reference.ID">
                    <a v-if="reference.link" :href="reference.link" target="_blank">
                        <span class="reference">{{ reference.namespace }}: </span>
                        <span class="reference">{{ reference.ID }}</span>
                    </a>
                    <span v-else>
                        <span class="reference">{{ reference.namespace }}: </span>
                        <span class="reference">{{ reference.ID }}</span>
                    </span>
                </li>
            </ol>
        </li>
    </ul>
    <div>
        <button class="button-back" @click="this.$router.back()"><< Back</button>
    </div>
</div>
</template>
