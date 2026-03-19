<script setup lang="ts">
import { computed } from 'vue';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Props {
    title: string;
    description?: string;
    svgContent?: string;
    pngDataUrl?: string;
    status: 'pending' | 'generating' | 'ready' | 'error';
    errorMessage?: string;
}

const props = withDefaults(defineProps<Props>(), {
    description: undefined,
    svgContent: undefined,
    pngDataUrl: undefined,
    errorMessage: undefined,
});

const emit = defineEmits<{
    regenerate: [];
    downloadPng: [];
    downloadSvg: [];
}>();

const statusConfig = computed(() => {
    switch (props.status) {
        case 'pending':
            return {
                icon: 'clock',
                label: 'En attente',
                color: 'text-gray-500 bg-gray-100 dark:bg-gray-800',
            };
        case 'generating':
            return {
                icon: 'spinner',
                label: 'Generation...',
                color: 'text-blue-500 bg-blue-100 dark:bg-blue-900/30',
            };
        case 'ready':
            return {
                icon: 'check',
                label: 'Pret',
                color: 'text-green-500 bg-green-100 dark:bg-green-900/30',
            };
        case 'error':
            return {
                icon: 'x',
                label: 'Erreur',
                color: 'text-red-500 bg-red-100 dark:bg-red-900/30',
            };
        default:
            return {
                icon: 'clock',
                label: 'Inconnu',
                color: 'text-gray-500 bg-gray-100',
            };
    }
});
</script>

<template>
    <Card class="overflow-hidden">
        <CardHeader class="pb-3">
            <div class="flex items-center justify-between">
                <CardTitle class="text-base">{{ title }}</CardTitle>
                <span
                    class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
                    :class="statusConfig.color"
                >
                    <svg
                        v-if="statusConfig.icon === 'spinner'"
                        class="h-3.5 w-3.5 animate-spin"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <svg
                        v-else-if="statusConfig.icon === 'check'"
                        class="h-3.5 w-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    <svg
                        v-else-if="statusConfig.icon === 'x'"
                        class="h-3.5 w-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    <svg
                        v-else
                        class="h-3.5 w-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {{ statusConfig.label }}
                </span>
            </div>
            <p v-if="description" class="text-sm text-gray-500 dark:text-gray-400">
                {{ description }}
            </p>
        </CardHeader>

        <CardContent>
            <!-- Preview area -->
            <div
                class="relative mb-4 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border bg-white dark:border-gray-700 dark:bg-gray-900"
            >
                <!-- Loading state -->
                <div v-if="status === 'generating'" class="flex flex-col items-center gap-2 text-gray-400">
                    <svg class="h-8 w-8 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span class="text-sm">Generation en cours...</span>
                </div>

                <!-- Pending state -->
                <div v-else-if="status === 'pending'" class="flex flex-col items-center gap-2 text-gray-400">
                    <svg class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span class="text-sm">Document en attente</span>
                </div>

                <!-- Error state -->
                <div v-else-if="status === 'error'" class="flex flex-col items-center gap-2 text-red-500">
                    <svg class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <span class="text-sm">{{ errorMessage || 'Erreur de generation' }}</span>
                </div>

                <!-- SVG Preview -->
                <div
                    v-else-if="svgContent && status === 'ready'"
                    class="h-full w-full p-2"
                    v-html="svgContent"
                />
            </div>

            <!-- Action buttons -->
            <div class="flex gap-2">
                <Button
                    v-if="status === 'ready'"
                    variant="outline"
                    size="sm"
                    class="flex-1 gap-1.5"
                    @click="emit('downloadPng')"
                >
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    PNG
                </Button>
                <Button
                    v-if="status === 'ready'"
                    variant="outline"
                    size="sm"
                    class="flex-1 gap-1.5"
                    @click="emit('downloadSvg')"
                >
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    SVG
                </Button>
                <Button
                    v-if="status === 'error' || status === 'ready'"
                    variant="outline"
                    size="sm"
                    class="gap-1.5"
                    @click="emit('regenerate')"
                >
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                </Button>
            </div>
        </CardContent>
    </Card>
</template>

<style scoped>
:deep(svg) {
    max-width: 100%;
    max-height: 100%;
    width: auto;
    height: auto;
}
</style>
