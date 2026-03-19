<script setup lang="ts">
import { computed } from 'vue';

interface Props {
    currentStep: number;
    totalSteps: number;
    stepLabels?: string[];
}

const props = withDefaults(defineProps<Props>(), {
    stepLabels: () => [],
});

const progressPercentage = computed(() => {
    return ((props.currentStep - 1) / (props.totalSteps - 1)) * 100;
});

const steps = computed(() => {
    return Array.from({ length: props.totalSteps }, (_, i) => ({
        number: i + 1,
        label: props.stepLabels[i] || `Etape ${i + 1}`,
        isComplete: i + 1 < props.currentStep,
        isCurrent: i + 1 === props.currentStep,
        isPending: i + 1 > props.currentStep,
    }));
});
</script>

<template>
    <div class="w-full">
        <!-- Desktop Progress -->
        <div class="hidden md:block">
            <div class="relative">
                <!-- Background line -->
                <div class="absolute top-4 left-0 h-0.5 w-full bg-gray-200 dark:bg-gray-700" />

                <!-- Progress line -->
                <div
                    class="absolute top-4 left-0 h-0.5 bg-blue-600 transition-all duration-500 dark:bg-blue-500"
                    :style="{ width: `${progressPercentage}%` }"
                />

                <!-- Steps -->
                <div class="relative flex justify-between">
                    <div
                        v-for="step in steps"
                        :key="step.number"
                        class="flex flex-col items-center"
                    >
                        <div
                            class="flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-medium transition-colors"
                            :class="{
                                'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500': step.isComplete || step.isCurrent,
                                'border-gray-300 bg-white text-gray-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-400': step.isPending,
                            }"
                        >
                            <svg
                                v-if="step.isComplete"
                                class="h-4 w-4"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M5 13l4 4L19 7"
                                />
                            </svg>
                            <span v-else>{{ step.number }}</span>
                        </div>
                        <span
                            class="mt-2 text-xs font-medium"
                            :class="{
                                'text-blue-600 dark:text-blue-400': step.isCurrent,
                                'text-gray-900 dark:text-gray-100': step.isComplete,
                                'text-gray-500 dark:text-gray-400': step.isPending,
                            }"
                        >
                            {{ step.label }}
                        </span>
                    </div>
                </div>
            </div>
        </div>

        <!-- Mobile Progress -->
        <div class="md:hidden">
            <div class="flex items-center justify-between">
                <span class="text-sm font-medium text-gray-900 dark:text-gray-100">
                    Etape {{ currentStep }} / {{ totalSteps }}
                </span>
                <span class="text-sm text-gray-500 dark:text-gray-400">
                    {{ stepLabels[currentStep - 1] || '' }}
                </span>
            </div>
            <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                <div
                    class="h-full bg-blue-600 transition-all duration-500 dark:bg-blue-500"
                    :style="{ width: `${(currentStep / totalSteps) * 100}%` }"
                />
            </div>
        </div>
    </div>
</template>
