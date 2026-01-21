<script>
import axios from 'axios';
import '/src/assets/PreviewTooltip.css';

export default {
    data() {
        return {
            entityType: '',
            ID: null,
            item: null,
            visible: false
        }
    },
    methods: {
        async fetchItem(ID = null) {
          try {
              const response = await axios.get('/api/' + this.entityType + '/detail/' + ID);
              this.item = response.data;
          } catch (error) {
              console.error('Error fetching item:', error);
          }
        },
        hide() {
            this.visible = false;
        },
        move(positionX, positionY) {
            this.$el.style.left = positionX + 'px';
            this.$el.style.top = positionY + 'px';
        },
        show(ID, positionX, positionY) {
            if (!ID)
                return;
            
            if (ID != this.ID)
            {
                this.fetchItem(ID);
                this.ID = ID;
            }
            this.move(positionX, positionY)
            this.visible = true;
        }
    }
}
</script>
