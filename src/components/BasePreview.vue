<script>
import axios from 'axios';
import '/src/assets/PreviewTooltip.css';

export default {
    data() {
        return {
            entityType: '',
            ID: null,
            item: null,
            visible: false,
            blurring: false,
            cursorPosition: {X: 0, Y: 0}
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
        blur() {
            let _this = this;
            this.blurring = true;
            setTimeout(function() {_this.blurCallback();}, 500);
        },
        blurCallback() {
            if (!this.blurring)
                return;
            let element = document.elementFromPoint(this.cursorPosition.X, 
                                                    this.cursorPosition.Y);
            while (element && element != this.$el)
                element = element.parentElement;
            if (!element)
                this.hide();
        },
        hide() {
            this.blurring = false;
            this.visible = false;
            document.removeEventListener('mousemove', this.onMouseMove);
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
            this.blurring = false;
            this.visible = true;
            document.addEventListener('mousemove', this.onMouseMove);
        },
        onMouseMove(event) {
            this.cursorPosition.X = event.clientX;
            this.cursorPosition.Y = event.clientY;
        }
    }
}
</script>
