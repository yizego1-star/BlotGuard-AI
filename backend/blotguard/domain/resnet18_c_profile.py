"""Inference profile frozen before the first ResNet-18 C sealed evaluation."""

MODEL_VERSION = "detector-resnet18-c-e12-4183daad"
WEIGHT_SHA256 = "4183daadaf8fadb42f71ba9dfebb02017dc7724bf5459c5a3d6fbc50c666f7f6"
BINARY_THRESHOLD = 0.00769696943461895

# Raw sigmoid boundaries for the class-balanced Platt risk policy.
RISK_LEVEL_VERSION = "experimental-resnet18-c-platt-balanced-v1"
RISK_LEVEL_BOUNDARIES = (
    0.022306289267423535,
    0.10802998030623727,
    0.49612359524960115,
    0.8394037147656772,
)
