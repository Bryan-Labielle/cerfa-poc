<script setup lang="ts">
import { Button } from '@/components/ui/button';

interface Props {
    disabled?: boolean;
    showSvg?: boolean;
    showPng?: boolean;
    showZip?: boolean;
    size?: 'sm' | 'default' | 'lg';
}

withDefaults(defineProps<Props>(), {
    disabled: false,
    showSvg: true,
    showPng: true,
    showZip: false,
    size: 'default',
});

const emit = defineEmits<{
    downloadPng: [];
    downloadSvg: [];
    downloadZip: [];
}>();
</script>

<template>
    <div class="flex flex-wrap gap-2">
        <Button
            v-if="showPng"
            variant="outline"
            :size="size"
            :disabled="disabled"
            class="gap-2"
            @click="emit('downloadPng')"
        >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Telecharger PNG
        </Button>

        <Button
            v-if="showSvg"
            variant="outline"
            :size="size"
            :disabled="disabled"
            class="gap-2"
            @click="emit('downloadSvg')"
        >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Telecharger SVG
        </Button>

        <Button
            v-if="showZip"
            :size="size"
            :disabled="disabled"
            class="gap-2"
            @click="emit('downloadZip')"
        >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
            </svg>
            Telecharger tout (ZIP)
        </Button>
    </div>
</template>
