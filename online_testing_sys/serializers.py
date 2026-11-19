
from rest_framework import serializers
from django.utils import timezone
from django.db import transaction
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.conf import settings
import secrets

from .models import (
    User,
    Test,
    Question,
    AnswerOption,
    TestAttempt,
    StudentAnswer,
)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "user_id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
            "proficiency_level",
        ]
        read_only_fields = ["user_id", "proficiency_level"]


class RegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=User.Role.choices, default=User.Role.STUDENT)
    teacher_code = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ["user_id", "username", "email", "first_name", "last_name", "password", "role", "teacher_code"]
        read_only_fields = ["user_id"]

    def validate(self, attrs):
        if attrs.get("role") == User.Role.TEACHER:
            expected_code = getattr(settings, "TEACHER_REGISTRATION_CODE", "")
            supplied_code = attrs.get("teacher_code", "")
            if not expected_code or not secrets.compare_digest(supplied_code, expected_code):
                raise serializers.ValidationError({
                    "teacher_code": "A valid teacher invitation code is required."
                })
        return attrs

    def create(self, validated_data):
        validated_data.pop("teacher_code", None)
        return User.objects.create_user(**validated_data)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": "Current password is incorrect."})
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["new_password"], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        from django.utils.encoding import force_str
        from django.utils.http import urlsafe_base64_decode
        from django.contrib.auth.tokens import default_token_generator

        try:
            user_id = force_str(urlsafe_base64_decode(attrs["uid"]))
            user = User.objects.get(pk=user_id, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            raise serializers.ValidationError({"token": "This reset link is invalid or has expired."})

        if not default_token_generator.check_token(user, attrs["token"]):
            raise serializers.ValidationError({"token": "This reset link is invalid or has expired."})
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["new_password"], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})

        attrs["user"] = user
        return attrs


class AnswerOptionSerializer(serializers.ModelSerializer):
    """Public serializer: does not reveal which option is correct."""

    class Meta:
        model = AnswerOption
        fields = ["option_id", "question", "option_text"]
        read_only_fields = ["option_id"]


class TeacherAnswerOptionSerializer(serializers.ModelSerializer):
    """Use this serializer only for teacher/admin operations."""

    class Meta:
        model = AnswerOption
        fields = [
            "option_id",
            "question",
            "option_text",
            "is_correct",
        ]
        read_only_fields = ["option_id"]


class QuestionSerializer(serializers.ModelSerializer):
    options = AnswerOptionSerializer(many=True, read_only=True)

    class Meta:
        model = Question
        fields = [
            "question_id",
            "test",
            "question_text",
            "question_type",
            "points",
            "options",
        ]
        read_only_fields = ["question_id"]

    def validate(self, attrs):
        question_type = attrs.get(
            "question_type",
            getattr(self.instance, "question_type", None),
        )

        if question_type == Question.QuestionType.TEXT:
            if self.instance and self.instance.options.exists():
                raise serializers.ValidationError(
                    "Remove existing answer options before changing "
                    "the question type to text."
                )

        return attrs


class TestSerializer(serializers.ModelSerializer):
    questions = QuestionSerializer(many=True, read_only=True)
    created_by = UserSerializer(read_only=True)

    class Meta:
        model = Test
        fields = [
            "test_id",
            "title",
            "description",
            "difficulty",
            "created_by",
            "time_limit_minutes",
            "status",
            "questions",
        ]
        read_only_fields = ["test_id", "created_by"]

    def validate_time_limit_minutes(self, value):
        if value < 1:
            raise serializers.ValidationError(
                "Time limit must be at least one minute."
            )
        return value


class TestOptionCreateSerializer(serializers.Serializer):
    option_text = serializers.CharField(max_length=500)
    is_correct = serializers.BooleanField()


class TestQuestionCreateSerializer(serializers.Serializer):
    question_text = serializers.CharField()
    points = serializers.IntegerField(min_value=1, default=1)
    options = TestOptionCreateSerializer(many=True, allow_empty=False)

    def validate_options(self, options):
        if len(options) < 2:
            raise serializers.ValidationError("Add at least two answer options.")
        if sum(option["is_correct"] for option in options) != 1:
            raise serializers.ValidationError("Mark exactly one option as correct.")
        return options


class TestCreateSerializer(serializers.ModelSerializer):
    questions = TestQuestionCreateSerializer(many=True, allow_empty=False)

    class Meta:
        model = Test
        fields = ["test_id", "title", "description", "difficulty", "time_limit_minutes", "status", "questions"]
        read_only_fields = ["test_id"]

    @transaction.atomic
    def create(self, validated_data):
        questions_data = validated_data.pop("questions")
        test = Test.objects.create(**validated_data)
        for question_data in questions_data:
            options_data = question_data.pop("options")
            question = Question.objects.create(test=test, **question_data)
            AnswerOption.objects.bulk_create([
                AnswerOption(question=question, **option_data)
                for option_data in options_data
            ])
        return test


class TestAttemptSerializer(serializers.ModelSerializer):
    student = UserSerializer(read_only=True)
    test_title = serializers.CharField(
        source="test.title",
        read_only=True,
    )

    class Meta:
        model = TestAttempt
        fields = [
            "attempt_id",
            "test",
            "test_title",
            "student",
            "started_at",
            "submitted_at",
            "score",
            "status",
        ]
        read_only_fields = [
            "attempt_id",
            "student",
            "started_at",
            "submitted_at",
            "score",
            "status",
        ]


class StudentAnswerSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentAnswer
        fields = [
            "student_answer_id",
            "attempt",
            "question",
            "selected_option",
            "answer_text",
            "is_correct",
            "points_awarded",
        ]
        read_only_fields = [
            "student_answer_id",
            "is_correct",
            "points_awarded",
        ]

    def validate(self, attrs):
        attempt = attrs.get(
            "attempt",
            getattr(self.instance, "attempt", None),
        )
        question = attrs.get(
            "question",
            getattr(self.instance, "question", None),
        )
        option = attrs.get(
            "selected_option",
            getattr(self.instance, "selected_option", None),
        )
        answer_text = attrs.get(
            "answer_text",
            getattr(self.instance, "answer_text", None),
        )

        request = self.context.get("request")

        if attempt and request:
            if attempt.student_id != request.user.pk:
                raise serializers.ValidationError(
                    "You can only submit answers for your own attempts."
                )

        if attempt and attempt.status != TestAttempt.Status.IN_PROGRESS:
            raise serializers.ValidationError(
                "This attempt has already been submitted."
            )

        if attempt and question and question.test_id != attempt.test_id:
            raise serializers.ValidationError(
                "The question must belong to the test being attempted."
            )

        if option and question and option.question_id != question.question_id:
            raise serializers.ValidationError(
                "The selected option must belong to this question."
            )

        if question:
            if question.question_type == Question.QuestionType.MULTIPLE_CHOICE:
                if option is None:
                    raise serializers.ValidationError(
                        {"selected_option": "Select an answer option."}
                    )
            elif question.question_type == Question.QuestionType.TEXT:
                if option is not None:
                    raise serializers.ValidationError(
                        "Text questions must not have a selected option."
                    )

        return attrs


class SubmitAttemptSerializer(serializers.Serializer):
    """Validates a request to submit an attempt."""

    attempt_id = serializers.IntegerField()

    def validate_attempt_id(self, value):
        request = self.context.get("request")

        try:
            attempt = TestAttempt.objects.get(
                attempt_id=value,
                student=request.user,
            )
        except TestAttempt.DoesNotExist:
            raise serializers.ValidationError(
                "Attempt not found."
            )

        if attempt.status != TestAttempt.Status.IN_PROGRESS:
            raise serializers.ValidationError(
                "This attempt has already been submitted."
            )

        self.context["attempt"] = attempt
        return value

    @transaction.atomic
    def save(self, **kwargs):
        attempt = self.context["attempt"]

        # Calculate the result from stored answers.
        answers = attempt.answers.select_related(
            "question",
            "selected_option",
        )

        earned_points = 0
        # Include unanswered questions in the total so they correctly score zero.
        total_points = sum(question.points for question in attempt.test.questions.all())

        for answer in answers:
            correct = (
                answer.selected_option is not None
                and answer.selected_option.is_correct
            )

            # Automatic grading for multiple-choice questions.
            if answer.question.question_type == Question.QuestionType.MULTIPLE_CHOICE:
                answer.is_correct = correct
                answer.points_awarded = (
                    answer.question.points if correct else 0
                )
                answer.save(
                    update_fields=["is_correct", "points_awarded"]
                )
                earned_points += answer.points_awarded

            # Text answers need a separate grading process.
            elif answer.question.question_type == Question.QuestionType.TEXT:
                if answer.is_correct is True:
                    earned_points += answer.points_awarded

        score = (
            earned_points / total_points * 100
            if total_points > 0
            else 0
        )

        attempt.score = round(score, 2)
        attempt.status = TestAttempt.Status.SUBMITTED
        attempt.submitted_at = timezone.now()
        attempt.save(
            update_fields=["score", "status", "submitted_at"]
        )

        return attempt
