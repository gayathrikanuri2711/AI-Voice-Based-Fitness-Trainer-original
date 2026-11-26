export function notImplementedHandler(featureName) {
  return (_req, res) => {
    res.status(501).json({
      success: false,
      message: `${featureName} will be connected in the database/integration phase.`
    });
  };
}
