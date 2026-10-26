-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `firstname` VARCHAR(100) NOT NULL,
    `lastname` VARCHAR(100) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` VARCHAR(50) NOT NULL DEFAULT 'user',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dashboard_preferences` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `widgets` JSON NOT NULL,
    `background` TEXT NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `dashboard_preferences_user_id_key`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `school_years` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `name` VARCHAR(20) NOT NULL,
    `start_date` VARCHAR(20) NOT NULL,
    `end_date` VARCHAR(20) NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT false,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `classes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `name` VARCHAR(100) NOT NULL,
    `level` VARCHAR(50) NOT NULL,
    `school_year` VARCHAR(20) NOT NULL,
    `description` TEXT NOT NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `students` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `class_id` INTEGER NOT NULL,
    `lastname` VARCHAR(100) NOT NULL,
    `firstname` VARCHAR(100) NOT NULL,
    `birthdate` VARCHAR(20) NOT NULL,
    `notes` TEXT NOT NULL,
    `gender` VARCHAR(20) NOT NULL DEFAULT '',
    `avs_number` VARCHAR(50) NOT NULL DEFAULT '',
    `native_language` VARCHAR(50) NOT NULL DEFAULT '',
    `spoken_language` VARCHAR(50) NOT NULL DEFAULT '',
    `religion` VARCHAR(50) NOT NULL DEFAULT '',
    `nationality` VARCHAR(50) NOT NULL DEFAULT '',
    `residence_country` VARCHAR(50) NOT NULL DEFAULT '',
    `commune` VARCHAR(100) NOT NULL DEFAULT '',
    `npa` VARCHAR(20) NOT NULL DEFAULT '',
    `street` VARCHAR(200) NOT NULL DEFAULT '',
    `street_number` VARCHAR(20) NOT NULL DEFAULT '',
    `address_complement` VARCHAR(200) NOT NULL DEFAULT '',
    `email` VARCHAR(255) NOT NULL DEFAULT '',
    `photo_url` TEXT NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_contacts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `student_id` INTEGER NOT NULL,
    `gender` VARCHAR(20) NOT NULL DEFAULT '',
    `lastname` VARCHAR(100) NOT NULL,
    `firstname` VARCHAR(100) NOT NULL,
    `relationship` VARCHAR(50) NOT NULL DEFAULT '',
    `birthdate` VARCHAR(20) NOT NULL DEFAULT '',
    `parental_authority` BOOLEAN NOT NULL DEFAULT false,
    `avs_number` VARCHAR(50) NOT NULL DEFAULT '',
    `nationality` VARCHAR(50) NOT NULL DEFAULT '',
    `residence_country` VARCHAR(50) NOT NULL DEFAULT '',
    `commune` VARCHAR(100) NOT NULL DEFAULT '',
    `npa` VARCHAR(20) NOT NULL DEFAULT '',
    `street` VARCHAR(200) NOT NULL DEFAULT '',
    `street_number` VARCHAR(20) NOT NULL DEFAULT '',
    `address_complement` VARCHAR(200) NOT NULL DEFAULT '',
    `phone_private` VARCHAR(30) NOT NULL DEFAULT '',
    `phone_work` VARCHAR(30) NOT NULL DEFAULT '',
    `email_private` VARCHAR(255) NOT NULL DEFAULT '',
    `email_work` VARCHAR(255) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_supports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `student_id` INTEGER NOT NULL,
    `support_type` VARCHAR(30) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `start_date` VARCHAR(20) NOT NULL DEFAULT '',
    `status` VARCHAR(20) NOT NULL DEFAULT '',
    `reference_person` VARCHAR(200) NOT NULL DEFAULT '',
    `remarks` TEXT NOT NULL DEFAULT '',
    `extra_time` BOOLEAN NOT NULL DEFAULT false,
    `extra_time_minutes` INTEGER NOT NULL DEFAULT 0,
    `computer` BOOLEAN NOT NULL DEFAULT false,
    `instructions_reread` BOOLEAN NOT NULL DEFAULT false,
    `instructions_reformulated` BOOLEAN NOT NULL DEFAULT false,
    `extra_material` BOOLEAN NOT NULL DEFAULT false,
    `extra_material_desc` TEXT NOT NULL DEFAULT '',
    `differentiated_format` BOOLEAN NOT NULL DEFAULT false,
    `differentiated_format_desc` TEXT NOT NULL DEFAULT '',
    `adult_dictation` BOOLEAN NOT NULL DEFAULT false,
    `other` BOOLEAN NOT NULL DEFAULT false,
    `other_desc` TEXT NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `student_supports_student_id_school_year_id_support_type_key`(`student_id`, `school_year_id`, `support_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `class_plans` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `class_id` INTEGER NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `plan_type` VARCHAR(20) NOT NULL DEFAULT 'classroom',
    `items` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `schedules` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `class_id` INTEGER NULL,
    `name` VARCHAR(100) NOT NULL,
    `slots` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `schedule_exceptions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `title` VARCHAR(200) NOT NULL,
    `type` VARCHAR(50) NOT NULL,
    `custom_type` VARCHAR(100) NOT NULL DEFAULT '',
    `start_date` VARCHAR(20) NOT NULL,
    `end_date` VARCHAR(20) NOT NULL,
    `all_day` BOOLEAN NOT NULL DEFAULT true,
    `start_time` VARCHAR(10) NOT NULL DEFAULT '',
    `end_time` VARCHAR(10) NOT NULL DEFAULT '',
    `class_id` INTEGER NULL,
    `location` VARCHAR(200) NOT NULL DEFAULT '',
    `description` TEXT NOT NULL DEFAULT '',
    `affects_slots` BOOLEAN NOT NULL DEFAULT true,
    `color` VARCHAR(20) NOT NULL DEFAULT '#f59e0b',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `journals` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `schedule_id` INTEGER NOT NULL,
    `slot_id` VARCHAR(100) NOT NULL,
    `lesson_date` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
    `content` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `journals_schedule_id_slot_id_lesson_date_key`(`schedule_id`, `slot_id`, `lesson_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `observations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `class_id` INTEGER NULL,
    `student_id` INTEGER NOT NULL,
    `discipline` VARCHAR(100) NOT NULL,
    `custom_discipline` VARCHAR(100) NOT NULL DEFAULT '',
    `observation_date` VARCHAR(20) NOT NULL,
    `start_time` VARCHAR(10) NOT NULL DEFAULT '',
    `end_time` VARCHAR(10) NOT NULL DEFAULT '',
    `per_objectives` JSON NOT NULL,
    `operational_objectives` TEXT NOT NULL DEFAULT '',
    `transversal_capability` VARCHAR(50) NOT NULL DEFAULT '',
    `custom_capability` VARCHAR(100) NOT NULL DEFAULT '',
    `validation` VARCHAR(30) NOT NULL DEFAULT '',
    `observation_text` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `absences` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `class_id` INTEGER NULL,
    `student_id` INTEGER NOT NULL,
    `absence_date` VARCHAR(20) NOT NULL,
    `start_time` VARCHAR(10) NOT NULL DEFAULT '',
    `end_time` VARCHAR(10) NOT NULL DEFAULT '',
    `reason` VARCHAR(50) NOT NULL,
    `custom_reason` VARCHAR(100) NOT NULL DEFAULT '',
    `remarks` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homeworks` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `class_id` INTEGER NULL,
    `week_start` VARCHAR(20) NOT NULL,
    `day_of_week` VARCHAR(10) NOT NULL,
    `discipline` VARCHAR(100) NOT NULL,
    `content` TEXT NOT NULL,
    `homework_type` VARCHAR(20) NOT NULL DEFAULT 'written',
    `custom_discipline` VARCHAR(100) NOT NULL DEFAULT '',
    `bg_color` VARCHAR(20) NOT NULL DEFAULT '#dbeafe',
    `border_color` VARCHAR(20) NOT NULL DEFAULT '#3b82f6',
    `teacher_notes` TEXT NOT NULL,
    `differentiations` JSON NOT NULL,
    `tracking` JSON NOT NULL,
    `carried_over` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homework_overrides` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `homework_id` INTEGER NOT NULL,
    `student_id` INTEGER NOT NULL,
    `content` TEXT NOT NULL,
    `remarks` TEXT NOT NULL,
    `is_hidden` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `homework_overrides_homework_id_student_id_key`(`homework_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homework_fiche_options` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `week_start` VARCHAR(20) NOT NULL,
    `parent_remarks` BOOLEAN NOT NULL DEFAULT false,
    `student_remarks` BOOLEAN NOT NULL DEFAULT false,
    `teacher_signature` BOOLEAN NOT NULL DEFAULT false,
    `student_signature` BOOLEAN NOT NULL DEFAULT false,
    `parent_signature` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `homework_fiche_options_class_id_week_start_key`(`class_id`, `week_start`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homework_student_weeks` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `student_id` INTEGER NOT NULL,
    `week_start` VARCHAR(20) NOT NULL,
    `remarks` TEXT NOT NULL,
    `parent_remarks` BOOLEAN NOT NULL DEFAULT false,
    `student_remarks` BOOLEAN NOT NULL DEFAULT false,
    `teacher_signature` BOOLEAN NOT NULL DEFAULT false,
    `student_signature` BOOLEAN NOT NULL DEFAULT false,
    `parent_signature` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `homework_student_weeks_class_id_student_id_week_start_key`(`class_id`, `student_id`, `week_start`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trackings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `class_id` INTEGER NULL,
    `student_id` INTEGER NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NOT NULL,
    `tracking_date` VARCHAR(20) NOT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'not_started',
    `custom_status_label` VARCHAR(50) NOT NULL DEFAULT '',
    `source` VARCHAR(20) NOT NULL DEFAULT 'manual',
    `source_homework_id` INTEGER NULL,
    `discipline` VARCHAR(100) NOT NULL DEFAULT '',
    `custom_discipline` VARCHAR(100) NOT NULL DEFAULT '',
    `per_objectives` JSON NOT NULL,
    `operational_objectives` TEXT NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `evaluations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `class_id` INTEGER NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `discipline` VARCHAR(100) NOT NULL,
    `custom_discipline` VARCHAR(100) NOT NULL DEFAULT '',
    `evaluation_type` VARCHAR(30) NOT NULL DEFAULT 'summative',
    `evaluation_date` VARCHAR(20) NOT NULL,
    `coefficient` DOUBLE NOT NULL DEFAULT 1,
    `semester` INTEGER NOT NULL DEFAULT 1,
    `remarks` TEXT NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `grades` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `evaluation_id` INTEGER NOT NULL,
    `student_id` INTEGER NOT NULL,
    `score` DOUBLE NOT NULL,
    `remark` VARCHAR(500) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `grades_evaluation_id_student_id_key`(`evaluation_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `per_objectives` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `title` TEXT NOT NULL,
    `cycle` VARCHAR(50) NOT NULL,
    `discipline` VARCHAR(200) NOT NULL,
    `domain` VARCHAR(200) NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `per_objectives_cycle_idx`(`cycle`),
    INDEX `per_objectives_discipline_idx`(`discipline`),
    UNIQUE INDEX `per_objectives_user_id_code_key`(`user_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `compensations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `evaluation_id` INTEGER NOT NULL,
    `student_id` INTEGER NOT NULL,
    `extra_time` BOOLEAN NOT NULL DEFAULT false,
    `extra_time_minutes` INTEGER NOT NULL DEFAULT 0,
    `computer` BOOLEAN NOT NULL DEFAULT false,
    `instructions_reread` BOOLEAN NOT NULL DEFAULT false,
    `instructions_reformulated` BOOLEAN NOT NULL DEFAULT false,
    `extra_material` BOOLEAN NOT NULL DEFAULT false,
    `extra_material_desc` TEXT NOT NULL DEFAULT '',
    `differentiated_format` BOOLEAN NOT NULL DEFAULT false,
    `differentiated_format_desc` TEXT NOT NULL DEFAULT '',
    `adult_dictation` BOOLEAN NOT NULL DEFAULT false,
    `other` BOOLEAN NOT NULL DEFAULT false,
    `other_desc` TEXT NOT NULL DEFAULT '',
    `general_remarks` TEXT NOT NULL DEFAULT '',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `compensations_evaluation_id_student_id_key`(`evaluation_id`, `student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shares` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `owner_user_id` INTEGER NOT NULL,
    `recipient_user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `target_school_year_id` INTEGER NULL,
    `permission` VARCHAR(20) NOT NULL DEFAULT 'read',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `shares_owner_user_id_recipient_user_id_school_year_id_key`(`owner_user_id`, `recipient_user_id`, `school_year_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `share_classes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `share_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,

    UNIQUE INDEX `share_classes_share_id_class_id_key`(`share_id`, `class_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `share_modules` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `share_id` INTEGER NOT NULL,
    `module` VARCHAR(50) NOT NULL,
    `permission` VARCHAR(20) NOT NULL,

    UNIQUE INDEX `share_modules_share_id_module_key`(`share_id`, `module`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_archives` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `school_year_name` VARCHAR(20) NOT NULL,
    `source_year_start_date` VARCHAR(20) NOT NULL DEFAULT '',
    `source_year_end_date` VARCHAR(20) NOT NULL DEFAULT '',
    `data` JSON NOT NULL,
    `summary` JSON NOT NULL,
    `imported_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `student_archives_student_id_school_year_name_key`(`student_id`, `school_year_name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `student_documents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `student_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `file_type` VARCHAR(100) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size_bytes` INTEGER NOT NULL DEFAULT 0,
    `content_base64` LONGTEXT NOT NULL DEFAULT '',
    `archive_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminders` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NOT NULL DEFAULT '',
    `reminder_date` VARCHAR(20) NOT NULL,
    `reminder_time` VARCHAR(10) NOT NULL DEFAULT '',
    `class_id` INTEGER NULL,
    `schedule_id` INTEGER NULL,
    `slot_id` VARCHAR(100) NULL,
    `source` VARCHAR(20) NOT NULL DEFAULT 'manual',
    `triggered` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `reminders_user_id_idx`(`user_id`),
    INDEX `reminders_class_id_idx`(`class_id`),
    INDEX `reminders_reminder_date_idx`(`reminder_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_preferences` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `theme` VARCHAR(50) NOT NULL DEFAULT '',
    `menu_order` JSON NOT NULL,
    `menu_hidden` JSON NOT NULL,
    `notes_pref` JSON NOT NULL,
    `reminders_pref` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_preferences_user_id_key`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `dashboard_preferences` ADD CONSTRAINT `dashboard_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `school_years` ADD CONSTRAINT `school_years_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `classes` ADD CONSTRAINT `classes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `classes` ADD CONSTRAINT `classes_school_year_id_fkey` FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `students` ADD CONSTRAINT `students_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_contacts` ADD CONSTRAINT `student_contacts_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_contacts` ADD CONSTRAINT `student_contacts_school_year_id_fkey` FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_contacts` ADD CONSTRAINT `student_contacts_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_supports` ADD CONSTRAINT `student_supports_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_supports` ADD CONSTRAINT `student_supports_school_year_id_fkey` FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_supports` ADD CONSTRAINT `student_supports_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `class_plans` ADD CONSTRAINT `class_plans_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedules` ADD CONSTRAINT `schedules_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedules` ADD CONSTRAINT `schedules_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedule_exceptions` ADD CONSTRAINT `schedule_exceptions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedule_exceptions` ADD CONSTRAINT `schedule_exceptions_school_year_id_fkey` FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedule_exceptions` ADD CONSTRAINT `schedule_exceptions_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journals` ADD CONSTRAINT `journals_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `journals` ADD CONSTRAINT `journals_schedule_id_fkey` FOREIGN KEY (`schedule_id`) REFERENCES `schedules`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `observations` ADD CONSTRAINT `observations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `absences` ADD CONSTRAINT `absences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `homeworks` ADD CONSTRAINT `homeworks_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `homework_overrides` ADD CONSTRAINT `homework_overrides_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `homework_fiche_options` ADD CONSTRAINT `homework_fiche_options_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `homework_student_weeks` ADD CONSTRAINT `homework_student_weeks_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trackings` ADD CONSTRAINT `trackings_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `evaluations` ADD CONSTRAINT `evaluations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `evaluations` ADD CONSTRAINT `evaluations_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `grades` ADD CONSTRAINT `grades_evaluation_id_fkey` FOREIGN KEY (`evaluation_id`) REFERENCES `evaluations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `grades` ADD CONSTRAINT `grades_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `per_objectives` ADD CONSTRAINT `per_objectives_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compensations` ADD CONSTRAINT `compensations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compensations` ADD CONSTRAINT `compensations_evaluation_id_fkey` FOREIGN KEY (`evaluation_id`) REFERENCES `evaluations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `compensations` ADD CONSTRAINT `compensations_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shares` ADD CONSTRAINT `shares_owner_user_id_fkey` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shares` ADD CONSTRAINT `shares_recipient_user_id_fkey` FOREIGN KEY (`recipient_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shares` ADD CONSTRAINT `shares_school_year_id_fkey` FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `share_classes` ADD CONSTRAINT `share_classes_share_id_fkey` FOREIGN KEY (`share_id`) REFERENCES `shares`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `share_classes` ADD CONSTRAINT `share_classes_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `share_modules` ADD CONSTRAINT `share_modules_share_id_fkey` FOREIGN KEY (`share_id`) REFERENCES `shares`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_archives` ADD CONSTRAINT `student_archives_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `student_documents` ADD CONSTRAINT `student_documents_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_preferences` ADD CONSTRAINT `user_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
