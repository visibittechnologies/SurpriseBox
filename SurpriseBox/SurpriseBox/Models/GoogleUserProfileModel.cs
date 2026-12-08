using System.ComponentModel.DataAnnotations;

namespace SurpriseBox.Models
{
    public class GoogleUserProfileModel
    {
        [Required(ErrorMessage = "Full Name is required.")]
        [StringLength(150, ErrorMessage = "Full Name cannot exceed 150 characters.")]
        public string FullName { get; set; }

        [Required(ErrorMessage = "Please select your Gender.")]
        [RegularExpression("^(Male|Female|Other)$", ErrorMessage = "Please select a valid Gender (Male, Female, or Other).")]
        public string Gender { get; set; }

        [RegularExpression(@"^(\+?[\d\s\-()]{10,15})?$", ErrorMessage = "Please enter a valid 10-digit Mobile Number (or leave it blank).")]
        public string MobileNumber { get; set; }
    }
}
