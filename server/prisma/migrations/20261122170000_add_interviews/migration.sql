-- YP-36 Phase 1 : module Entretien (base)
CREATE TABLE `interviews` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `class_id` INT NULL,
  `interview_date` VARCHAR(20) NOT NULL,
  `interview_time` VARCHAR(10) NOT NULL DEFAULT '',
  `main_subject` VARCHAR(200) NOT NULL DEFAULT '',
  `present_people` TEXT NOT NULL,
  `purposes` TEXT NOT NULL,
  `report` TEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `interviews_user_id_idx`(`user_id`),
  INDEX `interviews_student_id_idx`(`student_id`),
  CONSTRAINT `interviews_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `interviews_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `interviews_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
