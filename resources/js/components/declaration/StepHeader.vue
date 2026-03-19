<script setup lang="ts">
interface Props {
    title: string;
    description?: string;
    stepNumber?: number;
    documentCode?: string;
}

withDefaults(defineProps<Props>(), {
    description: undefined,
    stepNumber: undefined,
    documentCode: undefined,
});
</script>

<template>
    <div class="mb-8">
        <div class="flex items-center gap-3">
            <div
                v-if="stepNumber"
                class="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
            >
                <span class="text-lg font-semibold">{{ stepNumber }}</span>
            </div>
            <div>
                <div class="flex items-center gap-2">
                    <h1 class="text-2xl font-bold text-gray-900 dark:text-white">
                        {{ title }}
                    </h1>
                    <span
                        v-if="documentCode"
                        class="rounded-md bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                    >
                        {{ documentCode }}
                    </span>
                </div>
                <p
                    v-if="description"
                    class="mt-1 text-gray-600 dark:text-gray-400"
                >
                    {{ description }}
                </p>
            </div>
        </div>
    </div>
</template>
