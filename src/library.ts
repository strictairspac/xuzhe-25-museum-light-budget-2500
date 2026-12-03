import { defineComponent, h } from 'vue'
import type { App, PropType } from 'vue'
import type { Tone } from './core/types'
import { Button, ConfigProvider, Tag } from 'ant-design-vue'
import 'ant-design-vue/dist/reset.css'

const AppButton = defineComponent({
  inheritAttrs: false,
  props: { primary: Boolean, type: { type: String as PropType<'button' | 'submit' | 'reset'>, default: 'button' }, disabled: Boolean },
  setup(props, { attrs, slots }) {
    const render = () => h(Button, {
      ...attrs, class: ['app-button', props.primary ? 'primary' : 'secondary', attrs.class],
      ['htmlType']: props.type, type: props.primary ? 'primary' : 'default', disabled: props.disabled
    }, slots)
    return () => h(ConfigProvider, { autoInsertSpaceInButton: false }, { default: render })
  },
})

const StatusPill = defineComponent({
  props: { tone: { type: String as PropType<Tone>, default: 'neutral' } },
  setup(props, { slots }) {
    return () => h(Tag, { class: ['pill', props.tone], size: 'small' }, slots)
  },
})

export function installLibrary(app: App) {
  app.component('AppButton', AppButton)
  app.component('StatusPill', StatusPill)
}
